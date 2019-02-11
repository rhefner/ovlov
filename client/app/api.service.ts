import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';

@Injectable({
  providedIn: 'root'
})
export class ApiService {
  private __api = `/api`;

  constructor(private _http: HttpClient) {}

  getStates() {
    return this._http.get(`${this.__api}/states`);
  }

  /**
   * Get list of dealerships:
   *
   * states: ["California", "Oregon", "Nevada"]
   *
   * Returns:
   *
   * {
   *   "Nevada": {
   *     "Reno": "https://usdealers.volvocars.com/nv/reno/11555-so--virginia-st.html",
   *     "Las Vegas": "https://usdealers.volvocars.com/nv/las-vegas/5385-west-sahara-drive.html"
   *    },
   *    ...
   * }
   *
   * @param {string[]} states
   * @returns
   * @memberof ApiService
   */
  getDealerships(states: string[]) {
    return this._http.get(`${this.__api}/dealerships`);
  }

  /**
   * Get inventory links for states/dealerships wanted.
   *
   * Input: { "California": [], "Oregon": ["Beaverton"] }
   *
   * Returns:
   *
   * {
   *   "California": {
   *      "Bakersfield": [
   *        "https://www.volvocarsbakersfield.com/new-inventory/index.htm?ddcref=T1_YEXT_NewInv&utm_source=yext"
   *      ],
   *      "Burlingame": [
   *        "https://www.volvoofburlingame.com/new-inventory/index.htm?ddcref=T1_YEXT_NewInv"
   *      ],
   *      ...
   *   },
   *   ...
   * }
   *
   * @param {{ [s: string]: string[] }} input
   * @returns
   * @memberof ApiService
   */
  getInventory(input: { [s: string]: string[] }) {
    return this._http.get(`${this.__api}/dealerships/inventory`);
  }
}
