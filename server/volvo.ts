import axios from 'axios';
import xray from 'x-ray';
import * as phantomjs from 'phantom';
import nightmare from 'nightmare';

import { get, set } from './cache';
import { isObject } from 'util';

declare var $: any;

const crawl = xray();
const DEALERSHIPS_LINK_CLASS = 'c-directory-list-content-item-link';
const DEALERSHIPS_NEW_INVENTORY_LINK_SELECTOR = 'a[data-ya-track="newinventory"]';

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
 * Given dealership links, get their inventory links
 *
 * @param {string[]} urls
 * @returns
 */
export async function getInventoryLinksForDealerships(urls: string[]) {
  return await Promise.all(urls.map((u) => __getDealershipsInventoriesHelper(u)));
}

/**
 * Do the actual work to get dealership inventory links
 *
 * @param {string} url
 * @returns
 */
async function __getDealershipsInventoriesHelper(url: string) {
  let dealershipInventory = {};

  try {
    const cachedDealershipInventory = await get(`inventory:${url}`);

    if (cachedDealershipInventory) {
      console.log(`Retrieving inventory from dealership (${url}) from cache..`);
      return { [url]: cachedDealershipInventory };
    }

    dealershipInventory = await new nightmare()
      .goto(url)
      .evaluate(() =>
        Array.from((document as any).querySelectorAll(`a[data-ya-track="newinventory"]`)).map((v: any) => {
          const { href } = v;
          return href;
        })
      )
      .end();

    await set(`inventory:${url}`, dealershipInventory);
  } catch (e) {
    console.error(`Error retrieving inventory from dealership (${url}): ${e}`);
  }

  return { [url]: dealershipInventory };
  // return new Promise((resolve, reject) => {
  //   crawl(url, `${DEALERSHIPS_NEW_INVENTORY_LINK_SELECTOR}@href`)((err, obj) => {
  //     if (err) reject(`Error: ${err}`);
  //     else resolve(obj);
  //   });
  // });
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
