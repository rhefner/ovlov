import {
  MatButtonModule,
  MatCheckboxModule,
  MatOptionModule,
  MatSelectModule,
  MatSidenavModule
} from '@angular/material';
import { NgModule } from '@angular/core';

@NgModule({
  imports: [MatButtonModule, MatCheckboxModule, MatOptionModule, MatSelectModule, MatSidenavModule],
  exports: [MatButtonModule, MatCheckboxModule, MatOptionModule, MatSelectModule, MatSidenavModule]
})
export class AppMaterialModule {}
