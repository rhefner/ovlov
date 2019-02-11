import axios from 'axios';
import xray from 'x-ray';
import * as phantomjs from 'phantom';
import nightmare from 'nightmare';

import { get, set } from './cache';

declare var $: any;

const crawl = xray();
const DEALERSHIPS_LINK_CLASS = 'c-directory-list-content-item-link';
const DEALERSHIPS_NEW_INVENTORY_LINK_SELECTOR = 'a[data-ya-track="newinventory"]';
const merge = (target, ...sources) => {
  if (!sources.length) {
    return target;
  }
  const isObject = (item) => item && typeof item === 'object' && !Array.isArray(item);
  const source = sources.shift();

  if (isObject(target) && isObject(source)) {
    for (const key in source) {
      if (isObject(source[key])) {
        if (!target[key]) {
          Object.assign(target, { [key]: {} });
        }

        merge(target[key], source[key]);
      } else {
        Object.assign(target, { [key]: source[key] });
      }
    }
  }

  return merge(target, ...sources);
};

/**
 * Goes out to Volvo's site and gets all states where there are dealerships.
 *
 * @export
 * @returns
 */
export async function getStateLinks() {
  let states = {};

  try {
    const cachedStates = await get('states');

    if (cachedStates) {
      console.log(`Retrieving states from cache..`);
      return cachedStates;
    }

    states = await new nightmare()
      .goto('https://usdealers.volvocars.com/')
      .evaluate(() =>
        Array.from((document as any).querySelectorAll(`.c-directory-list-content-item-link`)).reduce(
          (a: any, v: any, i: any) => {
            const { innerHTML = 'none', href } = v; // href is link to state and innerHTML has State name.
            a[innerHTML] = href;
            return a;
          },
          {}
        )
      )
      .end();

    await set('states', states);
  } catch (e) {
    console.error(`Error retrieving states: ${e}`);
  }

  return states;
}

/**
 * Takes an array of states (retrieved from getStates above) and gets dealerships for each.
 *
 * @export
 * @param {string[]} [input=[]]
 * @returns
 */
export async function getDealershipLinksForStates(input: string[] = []) {
  try {
    console.log(`Getting dealerships for states '${input.join(',')}`);

    const allStates = await getStateLinks();
    const states = Object.keys(allStates)
      .filter((s) => input.indexOf(s) >= 0)
      .map((v) => [v, allStates[v]]);

    return Object.assign(
      {},
      ...(await Promise.all([...states.map(([s, l]) => __getDealershipLinksForStatesHelper(s, l))]))
    );
  } catch (e) {
    console.error(`Error retrieving dealerships for states '${input.join(',')}': ${e}`);
  }
}

/**
 * Takes in a state and URL for that state and retrieves dealership URLs.
 *
 * @param {string} state
 * @param {string} url
 * @returns
 */
async function __getDealershipLinksForStatesHelper(state: string, url: string) {
  let dealerships = {};

  try {
    const cachedDealerships = await get(`dealership:${state}`);

    if (cachedDealerships) {
      console.log(`Retrieving dealerships for ${state} from cache..`);
      return { [state]: cachedDealerships };
    }

    dealerships = await new nightmare()
      .goto(url)
      .evaluate(() =>
        Array.from((document as any).querySelectorAll(`.c-directory-list-content-item-link`)).reduce(
          (a: any, v: any, i: any) => {
            const { innerHTML = 'none', href } = v;
            a[innerHTML] = href;
            return a;
          },
          {}
        )
      )
      .end();

    await set(`dealership:${state}`, dealerships);
  } catch (e) {
    console.error(`Error retrieving dealerships for URL ${url}: ${e}`);
  }

  return { [state]: dealerships };
}

/**
 * Given a structure like:
 *
 * {
 *    "California": [],
 *    "Oregon": ["Beaverton"]
 * }
 *
 * Return their respective inventory portals:
 * 
 *  {
    "California": {
        "Bakersfield": [
            "https://www.volvocarsbakersfield.com/new-inventory/index.htm?ddcref=T1_YEXT_NewInv&utm_source=yext"
        ],
        "Burlingame": [
            "https://www.volvoofburlingame.com/new-inventory/index.htm?ddcref=T1_YEXT_NewInv"
        ],
        "Calabasas": [],
        "Carlsbad": [
            "https://www.volvocarsofcarlsbad.com/new-inventory/index.htm?ddcref=T1_YEXT_NewInv&utm_source=yext"
        ],
        "Cathedral City": [
            "https://www.volvocarsps.com/new-inventory/index.htm?ddcref=T1_YEXT_NewInv&utm_source=yext"
        ],
        ...
      },
      ...
    }
 *
 * @param {string[]} urls
 * @returns
 */
export async function getInventoryLinksForDealerships(dealerships: { [s: string]: string[] } = {}) {
  let inventoryLinks = {};

  try {
    const chosenStates = Object.keys(dealerships);
    const allDealershipsForChosenStates = await getDealershipLinksForStates(chosenStates);
    let inputForInventories: any[] = [];

    for (const state of chosenStates) {
      const locationsAndPortals = allDealershipsForChosenStates[state];
      const allLocations = Object.keys(locationsAndPortals);
      const chosenLocations = dealerships[state];

      for (const location of allLocations) {
        // Skip if not included in request
        if (chosenLocations.length && chosenLocations.indexOf(location) < 0) {
          continue;
        }

        const startPortal = locationsAndPortals[location];

        inputForInventories.push([state, location, startPortal]);
      }
    }

    inventoryLinks = merge(
      {},
      ...[
        ...(await Promise.all(
          inputForInventories.map(([state, location, startPortal]) =>
            __getDealershipsInventoriesHelper(state, location, startPortal)
          )
        ))
      ]
    );
  } catch (e) {
    console.error(`Error retrieving inventory links: ${e}`);
  }

  return inventoryLinks;
}

/**
 * Do the actual work to get dealership inventory links
 *
 * @param {string} url
 * @returns
 */
async function __getDealershipsInventoriesHelper(state: string, location: string, url: string) {
  let dealershipInventory = {};

  try {
    const cachedDealershipInventory = await get(`inventory:${state}:${location}`);

    if (cachedDealershipInventory) {
      console.log(`Retrieving inventory from dealership (${location}, ${state}) from cache..`);
      return { [state]: { [location]: cachedDealershipInventory } };
    }

    dealershipInventory = await new nightmare()
      .goto(url)
      .evaluate(() =>
        Array.from((document as any).querySelectorAll(`a[data-ya-track="newinventory"]`)).reduce(
          (a: string[], v: any, i: any) => {
            const { href } = v;
            if (a.indexOf(href) < 0) {
              a.push(href);
            }

            return a;
          },
          []
        )
      )
      .end();

    await set(`inventory:${state}:${location}`, dealershipInventory);
  } catch (e) {
    console.error(`Error retrieving inventory from dealership (${location}, ${state}): ${e}`);
  }

  return { [state]: { [location]: dealershipInventory } };
}

/*
export const getDealerships = async () => {
  let dealerships;

  try {
    const baseUrls = await getAllDealershipUrls();
    let inventoryUrls = await __getDealershipsInventoriesUrlsHelpers(baseUrls);
    let allBlackCars: any = [];

    // Pre-define filters (hopefully all dealerships are at least similar in this respect)
    inventoryUrls = inventoryUrls.map((url) => `${url}&search=T6+R-DESIGN&saveFacetState=true&year=2019&model=S60`);

    console.log('All Dealership Inventory URLs:\n', inventoryUrls.join('\n'));

    let matchingCars = (await Promise.all([
      ...inventoryUrls
        .filter((i: any) => i.match(/southbay/i))
        .map((url: any) => {
          return new Promise(async (resolve, reject) => {
            // if (url.match(/volvocarsfresno|volvomv|volvocarssandiego|volvomonterey/)) { // Have input fields
            //   url = `${url}&year=2019-`;
            // } else { // Have radio buttons
            //   url = `${url}&year=2019`;
            // }

            let allLinks = await __getMatchingModelLinks(url);
            let matchedLinks = await __traverseMatches(allLinks);

            allBlackCars = allBlackCars.concat(allLinks);

            resolve({
              url,
              links: allLinks,
              matches: matchedLinks
            });
          });
        })
    ])).filter((i: any) => i.links && i.links.length);

    dealerships = {
      baseUrls,
      inventoryUrls,
      allBlackCars,
      matchingCars
    };
  } catch (e) {
    console.error(`Error: ${e}`);
  }

  return dealerships;
};
*/

async function __getMatchingModelLinks(url: string) {
  let phantom: phantomjs.PhantomJS | undefined;
  let links = [];

  try {
    phantom = await phantomjs.create(['--ignore-ssl-errors=yes', '--load-images=no'], {
      logLevel: 'warn'
    });
    const page = await phantom.createPage();
    page.on('onConsoleMessage', function(msg: any) {
      console.log(msg);
    });
    let status = await page.open(url);
    links = await page.evaluate(function() {
      try {
        var modelLinks = $(
          '.url',
          $.grep($('.hproduct.auto.volvo'), function(i: any) {
            return $(i)
              .html()
              .match(/black\s+stone/i);
          })
        )
          .toArray()
          .map(function(i: any) {
            return i.href;
          });

        return modelLinks;
      } catch (e) {
        console.error('Error looking up model links:', e);
      }
    });
  } catch (e) {
    console.error('Error in __getMatchingModelLinks:', e);
  } finally {
    if (phantom) phantom.exit(0);
  }

  return links;
}

async function __traverseMatches(input: string[]) {
  let phantom: phantomjs.PhantomJS | undefined;
  let links: any[] = [];

  try {
    await Promise.all([
      ...input.map(async (link) => {
        console.log('Finding out if Black S60 has required packages:', link);
        phantom = await phantomjs.create(['--ignore-ssl-errors=yes', '--load-images=no'], {
          logLevel: 'warn'
        });
        let page = await phantom.createPage();
        page.on('onConsoleMessage', function(msg: any) {
          console.log(msg);
        });
        let status = await page.open(link);

        const matched = await page.evaluate(function() {
          var OPTIONS_TO_MATCH = ['advance', 'bowers'];

          try {
            var optionsRegex = new RegExp(OPTIONS_TO_MATCH.join('|'), 'i');
            var options = $('#Options')
              .text()
              .split('\n');

            var optionsMatches = $.grep(options, function(i: any) {
              return optionsRegex.test(i);
            });

            console.log('options matches:', optionsMatches);

            return optionsMatches.length;
          } catch (e) {
            console.error('Error looking up options:', e);
            return false;
          }
        });

        if (matched) {
          console.log('--- matched?', matched, 'link:', link);
          links.push(link);
        }
      })
    ]);
  } catch (e) {
    console.error('Error in __traverseMatches:', e);
  } finally {
    if (phantom) phantom.exit(0);
  }

  return links;
}
