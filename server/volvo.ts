import axios from 'axios';
import xray from 'x-ray';
import * as phantomjs from 'phantom';
import nightmare from 'nightmare';
import { isObject } from 'util';

declare var $: any;

const crawl = xray();
const DEALERSHIPS = [
  'https://usdealers.volvocars.com/ca.html'
  // 'https://usdealers.volvocars.com/nv.html',
  // 'https://usdealers.volvocars.com/az.html',
  // 'https://usdealers.volvocars.com/or.html'
  // 'https://usdealers.volvocars.com/wa.html'
];
const DEALERSHIPS_LINK_CLASS = 'c-directory-list-content-item-link';
const DEALERSHIPS_NEW_INVENTORY_LINK_SELECTOR = 'a[data-ya-track="newinventory"]';

export const getStates = async () => {
  let states = {};

  try {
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
  } catch (e) {
    console.error(`Error retrieving states: ${e}`);
  }

  return states;
};

export const getAllDealershipUrls = async () => {
  return <string[]>(
    (await Promise.all([...DEALERSHIPS.map((i) => __getDealershipsUrlsHelper(i))])).reduce(
      (a: any, v: any, i) => (a = a.concat(v)),
      []
    )
  );
};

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

async function __getDealershipsUrlsHelper(url: string) {
  console.log(`Starting __getDealershipsUrlsHelper`);
  return new Promise((resolve, reject) => {
    crawl(url, `a.${DEALERSHIPS_LINK_CLASS}`, ['@href'])((err, obj) => {
      if (err) reject(`Error: ${err}`);
      else resolve(obj);
    });
  });
}

async function __getDealershipsInventoriesUrlsHelpers(urls: string[]) {
  // console.log(`Starting getDealershipsInventories: ${urls.join(',')}`);
  return await Promise.all(urls.map((u) => __getDealershipsInventoriesHelper(u)));
}

async function __getDealershipsInventoriesHelper(url: string) {
  // console.log(`Starting __getDealershipsInventoriesHelper: ${url}`);

  return new Promise((resolve, reject) => {
    crawl(url, `${DEALERSHIPS_NEW_INVENTORY_LINK_SELECTOR}@href`)((err, obj) => {
      if (err) reject(`Error: ${err}`);
      else resolve(obj);
    });
  });
}
