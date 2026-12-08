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
import { RoutineImportModalComponent } from '../../components/routine-import-modal/routine-import-modal.component';
import { PlateCalculatorModalComponent } from '../../components/plate-calculator-modal/plate-calculator-modal.component';
import { ExerciseSwapModalComponent } from '../../components/exercise-swap-modal/exercise-swap-modal.component';
import { ActiveWorkoutModalComponent } from '../../components/active-workout-modal/active-workout-modal.component';
import { ActiveWorkoutBarComponent } from '../../components/active-workout-bar/active-workout-bar.component';
import { InjuryIconComponent } from '../../components/injury-icon/injury-icon.component';
import { EquipmentCategoryGridComponent } from '../../components/equipment-category-grid/equipment-category-grid.component';
import { MultiWeekCalendarComponent } from '../../components/multi-week-calendar/multi-week-calendar.component';

@NgModule({
  imports: [
    CommonModule,
    IonicModule,
    FormsModule,
    ReactiveFormsModule,
    SharedModule,
    ExerciseCardComponent,
    ExerciseDetailModalComponent,
    HoverAnimDirective,
    ProgramCreateChoiceComponent,
    ProgramPreviewModalComponent,
    RoutineImportModalComponent,
    PlateCalculatorModalComponent,
    ExerciseSwapModalComponent,
    ActiveWorkoutModalComponent,
    ActiveWorkoutBarComponent,
    InjuryIconComponent,
    EquipmentCategoryGridComponent,
    MultiWeekCalendarComponent,
    ProgramBuilderPageRoutingModule,
  ],
  declarations: [ProgramBuilderPage, ManualBuilderPage, ProgramDetailPage],
})
export class ProgramBuilderPageModule {}