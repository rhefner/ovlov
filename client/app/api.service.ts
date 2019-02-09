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
}
