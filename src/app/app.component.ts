import { Component, OnInit } from '@angular/core';
import { AuthService } from './services/auth.service';
import { registerCustomEquipmentIcons } from './shared/equipment-icons';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  standalone: false,
})
export class AppComponent implements OnInit {
  constructor(private authService: AuthService) {
    registerCustomEquipmentIcons();
  }

  ngOnInit() {
    void this.authService.refreshSession();
  }
}