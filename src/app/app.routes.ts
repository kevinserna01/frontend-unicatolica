import { Routes } from '@angular/router';
import { LoginComponent } from './login/login.component';
import { LayoutComponent } from './layout/layout.component';
import { PorteroRegistroComponent } from './portero/registro/portero-registro.component';
import { AdminDashboardComponent } from './admin/dashboard/admin-dashboard.component';
import { AdminSedesComponent } from './admin/sedes/admin-sedes.component';
import { AdminFacultadesComponent } from './admin/facultades/admin-facultades.component';
import { AdminProgramasComponent } from './admin/programas/admin-programas.component';
import { AdminUsuariosComponent } from './admin/usuarios/admin-usuarios.component';

import { AdminCargaMasivaComponent } from './admin/carga-masiva/admin-carga-masiva.component';
import { adminGuard } from './shared/guards/admin.guard';

export const routes: Routes = [
  {
    path: 'login',
    component: LoginComponent
  },
  {
    path: 'dashboard',
    component: LayoutComponent,
    children: [
      {
        path: '',
        redirectTo: 'portero/registro',
        pathMatch: 'full'
      },
      {
        path: 'portero/registro',
        component: PorteroRegistroComponent
      },
      {
        path: 'admin/metricas',
        component: AdminDashboardComponent,
        canActivate: [adminGuard]
      },
      {
        path: 'admin/sedes',
        component: AdminSedesComponent,
        canActivate: [adminGuard]
      },
      {
        path: 'admin/programas',
        component: AdminProgramasComponent,
        canActivate: [adminGuard]
      },
      {
        path: 'admin/facultades',
        component: AdminFacultadesComponent,
        canActivate: [adminGuard]
      },
      {
        path: 'admin/usuarios',
        component: AdminUsuariosComponent,
        canActivate: [adminGuard]
      },
      {
        path: 'admin/carga-masiva',
        component: AdminCargaMasivaComponent,
        canActivate: [adminGuard]
      }
    ]
  },
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full'
  },
  {
    path: '**',
    redirectTo: 'login'
  }
];
