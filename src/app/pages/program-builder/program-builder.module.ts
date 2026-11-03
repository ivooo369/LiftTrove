import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { SharedModule } from '../../shared.module';
import { ProgramBuilderPageRoutingModule } from './program-builder-routing.module';
import { ProgramBuilderPage } from './program-builder.page';
import { ManualBuilderPage } from '../manual-builder/manual-builder.page';
import { ProgramDetailPage } from '../program-detail/program-detail.page';
import { ExerciseCardComponent } from '../../components/exercise-card/exercise-card.component';
import { ExerciseDetailModalComponent } from '../../components/exercise-detail-modal/exercise-detail-modal.component';
import { HoverAnimDirective } from '../../components/hover-anim/hover-anim.directive';
import { ProgramCreateChoiceComponent } from '../../components/program-create-choice/program-create-choice.component';
import { ProgramPreviewModalComponent } from '../../components/program-preview-modal/program-preview-modal.component';

@NgModule({
  imports: [
    CommonModule,
    IonicModule,
    ReactiveFormsModule,
    SharedModule,
    ExerciseCardComponent,
    ExerciseDetailModalComponent,
    HoverAnimDirective,
    ProgramCreateChoiceComponent,
    ProgramPreviewModalComponent,
    ProgramBuilderPageRoutingModule,
  ],
  declarations: [ProgramBuilderPage, ManualBuilderPage, ProgramDetailPage],
})
export class ProgramBuilderPageModule {}