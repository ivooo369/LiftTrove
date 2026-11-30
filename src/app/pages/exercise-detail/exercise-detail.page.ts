import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AlertController, NavController } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { DbExercise, getExerciseImages, getExerciseThumb } from '../../models/database.types';
import { ExerciseService } from '../../services/exercise.service';
import { equipmentIcon, formatEquipmentName, getAuxiliaryEquipment, registerCustomEquipmentIcons } from '../../shared/equipment-icons';
import { getEquipmentImageUrl, getMuscleImageUrl } from '../../shared/asset-urls';
import { formatMuscleName } from '../../shared/muscle-map';

@Component({
  selector: 'app-exercise-detail',
  templateUrl: './exercise-detail.page.html',
  styleUrls: ['./exercise-detail.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class ExerciseDetailPage implements OnInit {
  readonly exercise = signal<DbExercise | null>(null);
  readonly similar = signal<DbExercise[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private alertController: AlertController,
    private navCtrl: NavController,
    private exerciseService: ExerciseService
  ) {
    registerCustomEquipmentIcons();
  }

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.error.set('No exercise id in the URL.');
      this.loading.set(false);
      return;
    }
    void this.loadExercise(id);
  }

  async loadExercise(id: string) {
    try {
      const exercise = await this.exerciseService.getExerciseById(id);
      this.exercise.set(exercise);
      const primaryMuscle = exercise.primary_muscles?.[0];
      if (primaryMuscle || exercise.variation_group) {
        try {
          this.similar.set(
            await this.exerciseService.getSimilarExercises(
              primaryMuscle || '',
              id,
              6,
              exercise.variation_group
            )
          );
        } catch {
          // Similar exercises are optional - the page still renders without them
        }
      }
    } catch (err) {
      this.error.set(
        err instanceof Error ? err.message : 'Failed to load the exercise'
      );
    } finally {
      this.loading.set(false);
    }
  }

  getImages(ex: DbExercise): string[] {
    return getExerciseImages(ex);
  }

  getThumb(ex: DbExercise): string {
    return getExerciseThumb(ex);
  }

  equipmentIcon(eq: string): string {
    return equipmentIcon(eq);
  }

  formatEquipment(eq: string | null | undefined): string {
    return formatEquipmentName(eq);
  }

  getAuxEquipment(ex: DbExercise): string | null {
    return getAuxiliaryEquipment(ex);
  }

  equipmentImg(eq: string): string | null {
    return getEquipmentImageUrl(eq);
  }

  muscleImg(muscle: string): string | null {
    return getMuscleImageUrl(muscle);
  }

  forceIcon(force: string | null): string {
    if (force === 'push') {
      return 'arrow-up-circle-outline';
    }
    if (force === 'pull') {
      return 'arrow-down-circle-outline';
    }
    return 'arrow-forward-circle-outline';
  }

  capitalize(value: string): string {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  getMetLevel(met: number): string {
    if (met >= 8) return 'High Burn';
    if (met >= 5) return 'Moderate Burn';
    return 'Low / Steady';
  }

  formatMuscle(muscle: string): string {
    return formatMuscleName(muscle);
  }

  back() {
    this.navCtrl.back();
  }

  trackById(_index: number, exercise: DbExercise) {
    return exercise.id;
  }

  openSimilar(exercise: DbExercise) {
    this.router.navigate(['/exercises', exercise.id]);
  }

  async onMuscleClick(muscle: string) {
    const friendlyName = this.formatMuscle(muscle);
    const alert = await this.alertController.create({
      header: `Explore ${friendlyName}?`,
      message: `Filter the exercise library for ${friendlyName} exercises.`,
      cssClass: 'alert-gold',
      buttons: [
        {
          text: 'Cancel',
          role: 'cancel',
        },
        {
          text: `Show ${friendlyName} exercises`,
          handler: () => {
            this.router.navigate(['/tabs/exercises'], {
              queryParams: { muscle },
            });
          },
        },
      ],
    });
    await alert.present();
  }
}
