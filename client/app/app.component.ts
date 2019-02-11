import { Component, OnInit, OnDestroy } from '@angular/core';
import { ApiService } from './api.service';
import { untilDestroyed } from 'ngx-take-until-destroy';
import { FormControl, FormGroup } from '@angular/forms';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss']
})
export class AppComponent implements OnInit, OnDestroy {
  title = 'ovlov';
  states = {};
  dealerships = {};
  inventory = {};
  filterForm = new FormGroup({
    state: new FormControl('')
  });
  private __selected: any = {};

  constructor(private _api: ApiService) {}

  ngOnInit() {
    // Get states from API and show in filter list
    this._api
      .getStates()
      .pipe(untilDestroyed(this))
      .subscribe((i) => (this.states = i));

    // Listen to changes for filter form
    this.filterForm.valueChanges.subscribe((val) => {
      console.log('filterForm Changed:', val);
      const fields = Object.keys(val);

      for (const field of fields) {
        if (field === 'state') {
          this.__selected['state'] = val[field];
        }
      }

      console.log('filterForm after:', this.__selected);
    });
  }

  ngOnDestroy() {
    /* Stub for untilDestroyed */
  }
}
