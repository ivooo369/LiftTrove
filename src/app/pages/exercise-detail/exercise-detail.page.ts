import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { NavController } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { DbExercise } from '../../models/database.types';
import { ExerciseService } from '../../services/exercise.service';
import { equipmentIcon } from '../../shared/equipment-icons';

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
    addIcons({ 'bench-outline': 'assets/images/bench-outline.svg' });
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
      const primaryMuscle = exercise.target_muscles[0];
      if (primaryMuscle) {
        try {
          this.similar.set(
            await this.exerciseService.getSimilarExercises(primaryMuscle, id, 4)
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

  equipmentIcon(eq: string): string {
    return equipmentIcon(eq);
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
    const alert = await this.alertController.create({
      header: 'Show exercises for this muscle?',
      message: `Filter the exercise library for ${muscle}.`,
      cssClass: 'alert-gold',
      buttons: [
        {
          text: 'Cancel',
          role: 'cancel',
        },
        {
          text: 'Show exercises',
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