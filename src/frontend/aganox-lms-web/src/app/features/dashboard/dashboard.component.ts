import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { AuthService } from '../../core/auth.service';
import {
  AdminDashboard,
  DashboardService,
  EmployeeDashboard,
  LeaveBalanceSummary,
  ManagerDashboard
} from '../../core/dashboard.service';
import { LocalizedDatePipe } from '../../core/localized-date.pipe';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, TranslatePipe, LocalizedDatePipe],
  template: `
    <header class="mb-4">
      <h1>{{ 'dashboard.title' | translate }}</h1>
      <p>{{ 'dashboard.welcome' | translate:{ name: auth.user()?.userName } }}</p>
    </header>

    @if (error()) {
      <div class="alert alert-danger">{{ error() }}</div>
    }

    @if (employee()) {
      <section class="gov-section dashboard-panel">
        <div class="gov-section-head">
          <span>{{ 'dashboard.myLeave' | translate }}</span>
          <a routerLink="/leave/apply" class="btn btn-sm btn-aganox">
            <i class="bi bi-plus-lg" aria-hidden="true"></i>{{ 'dashboard.applyLeave' | translate }}
          </a>
        </div>
        <div class="gov-section-body">
          <div class="ax-stats">
            @for (b of employee()!.balances; track b.leaveTypeCode) {
              <div class="ax-stat dashboard-balance-card" [attr.data-leave-code]="b.leaveTypeCode">
                <div class="ax-stat-label">
                  <span class="badge dashboard-leave-badge" [attr.data-leave-code]="b.leaveTypeCode">{{ b.leaveTypeCode }}</span>
                  {{ leaveTypeLabel(b) }}
                </div>
                <div class="gov-stat-value">{{ b.remaining }}</div>
                <div class="ax-stat-hint">{{ 'dashboard.daysRemaining' | translate }}</div>
              </div>
            } @empty {
              <p class="ax-empty mb-0">{{ 'dashboard.noLeaveBalances' | translate }}</p>
            }
          </div>

          <hr class="ax-divider" />

          <div class="row g-4">
            <div class="col-lg-6">
              <h2 class="ax-subhead">{{ 'dashboard.upcomingLeave' | translate }}</h2>
              <ul class="ax-list">
                @for (l of employee()!.upcomingLeaves; track l.id) {
                  <li>
                    <span>{{ l.fromDate | localizedDate }} – {{ l.toDate | localizedDate }}</span>
                    <span class="text-muted small">{{ l.leaveTypeName }}</span>
                  </li>
                } @empty {
                  <li class="ax-empty">{{ 'dashboard.noUpcomingLeave' | translate }}</li>
                }
              </ul>
            </div>
            <div class="col-lg-6">
              <h2 class="ax-subhead">{{ 'dashboard.pendingRequests' | translate }}</h2>
              <ul class="ax-list">
                @for (l of employee()!.pendingRequests; track l.id) {
                  <li>
                    <span>{{ l.fromDate | localizedDate }} · {{ l.leaveTypeName }}</span>
                    <span class="badge text-bg-secondary">{{ ('status.' + l.status) | translate }}</span>
                  </li>
                } @empty {
                  <li class="ax-empty">{{ 'dashboard.noPendingRequests' | translate }}</li>
                }
              </ul>
            </div>
          </div>
        </div>
      </section>
    }

    @if (manager() || admin()) {
      <section class="gov-section dashboard-panel">
        <div class="gov-section-head">
          <span>{{ 'dashboard.organization' | translate }}</span>
          @if (admin() && auth.hasPermission('Reports.View')) {
            <a routerLink="/reports" class="btn btn-sm btn-outline-primary">
              <i class="bi bi-bar-chart-line" aria-hidden="true"></i>{{ 'dashboard.openReports' | translate }}
            </a>
          }
        </div>
        <div class="gov-section-body">
          <div class="ax-stats">
            @if (admin()) {
              <div class="ax-stat">
                <div class="ax-stat-label"><i class="bi bi-people" aria-hidden="true"></i>{{ 'dashboard.employees' | translate }}</div>
                <div class="gov-stat-value">{{ admin()!.totalEmployees }}</div>
              </div>
              <div class="ax-stat">
                <div class="ax-stat-label"><i class="bi bi-person-check" aria-hidden="true"></i>{{ 'dashboard.active' | translate }}</div>
                <div class="gov-stat-value">{{ admin()!.activeEmployees }}</div>
              </div>
              <div class="ax-stat">
                <div class="ax-stat-label"><i class="bi bi-calendar2-x" aria-hidden="true"></i>{{ 'dashboard.onLeaveToday' | translate }}</div>
                <div class="gov-stat-value">{{ admin()!.onLeaveToday }}</div>
              </div>
            }
            <div class="ax-stat">
              <div class="ax-stat-label"><i class="bi bi-inbox" aria-hidden="true"></i>{{ 'dashboard.pendingApprovals' | translate }}</div>
              <div class="gov-stat-value ax-gradient-text">{{ manager() ? manager()!.pendingApprovalsCount : admin()!.pendingApprovals }}</div>
              @if (manager()) {
                <a routerLink="/approvals" class="small">{{ 'dashboard.goToInbox' | translate }} →</a>
              }
            </div>
          </div>

          @if (manager()) {
            <hr class="ax-divider" />
            <div class="row g-4">
              <div class="col-lg-5">
                <h2 class="ax-subhead">{{ 'dashboard.onLeaveToday' | translate }}</h2>
                <ul class="ax-list">
                  @for (t of manager()!.teamOnLeaveToday; track t.employeeId) {
                    <li><span>{{ t.employeeName }}</span><span class="text-muted small">{{ t.leaveTypeName }}</span></li>
                  } @empty {
                    <li class="ax-empty">{{ 'dashboard.fullTeamAvailable' | translate }}</li>
                  }
                </ul>
              </div>
              <div class="col-lg-7">
                <h2 class="ax-subhead">{{ 'dashboard.teamCalendar' | translate }}</h2>
                <div class="d-flex flex-wrap gap-1">
                  @for (entry of manager()!.teamCalendar; track entry.date + entry.employeeId) {
                    <span class="badge text-bg-light" [title]="entry.employeeName">
                      {{ entry.date.slice(8) }} {{ entry.leaveTypeCode.charAt(0) }}
                    </span>
                  } @empty {
                    <span class="ax-empty">{{ 'dashboard.noTeamLeaveMonth' | translate }}</span>
                  }
                </div>
              </div>
            </div>
          }

          @if (admin()) {
            <hr class="ax-divider" />
            <div class="row g-4">
              <div class="col-lg-6">
                <h2 class="ax-subhead">{{ 'dashboard.leaveByDepartment' | translate }}</h2>
                @for (d of admin()!.leavesByDepartment; track d.departmentName) {
                  <div class="mb-3">
                    <div class="d-flex justify-content-between small mb-1"><span>{{ d.departmentName }}</span><span class="text-muted">{{ d.totalDays }}d</span></div>
                    <div class="ax-bar"><span [style.width.%]="barWidth(d.totalDays)"></span></div>
                  </div>
                } @empty {
                  <p class="ax-empty mb-0">{{ 'dashboard.noApprovedLeaveData' | translate }}</p>
                }
              </div>
              <div class="col-lg-6">
                <h2 class="ax-subhead">{{ 'dashboard.monthlyTrend' | translate }}</h2>
                @for (m of admin()!.monthlyTrend; track m.month) {
                  <div class="mb-3">
                    <div class="d-flex justify-content-between small mb-1"><span>{{ m.month }}</span><span class="text-muted">{{ 'dashboard.reqCount' | translate:{ days: m.totalDays, count: m.requestCount } }}</span></div>
                    <div class="ax-bar ax-bar-success"><span [style.width.%]="barWidth(m.totalDays)"></span></div>
                  </div>
                } @empty {
                  <p class="ax-empty mb-0">{{ 'dashboard.noTrendData' | translate }}</p>
                }
              </div>
            </div>
          }
        </div>
      </section>
    }
  `
})
export class DashboardComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly dashboard = inject(DashboardService);
  private readonly translate = inject(TranslateService);

  readonly employee = signal<EmployeeDashboard | null>(null);
  readonly manager = signal<ManagerDashboard | null>(null);
  readonly admin = signal<AdminDashboard | null>(null);
  readonly error = signal('');
  private maxBar = 1;

  ngOnInit(): void {
    const year = new Date().getFullYear();
    const month = new Date().getMonth() + 1;

    this.dashboard.getEmployee(year).subscribe({
      next: (data) => this.employee.set(data),
      error: () => undefined
    });

    if (this.auth.hasPermission('Leave.ViewTeam') || this.auth.hasRole('Manager')) {
      this.dashboard.getManager(year, month).subscribe({
        next: (data) => this.manager.set(data),
        error: () => undefined
      });
    }

    if (this.auth.hasPermission('Leave.ViewAll') || this.auth.hasRole('HR') || this.auth.hasRole('Administrator')) {
      this.dashboard.getAdmin(year).subscribe({
        next: (data) => {
          this.admin.set(data);
          this.maxBar = Math.max(
            1,
            ...data.leavesByDepartment.map((x) => x.totalDays),
            ...data.monthlyTrend.map((x) => x.totalDays)
          );
        },
        error: (err) => this.error.set(err.error?.errors?.[0] ?? this.translate.instant('dashboard.adminLoadFailed'))
      });
    }
  }

  barWidth(value: number): number {
    return Math.min(100, (value / this.maxBar) * 100);
  }

  leaveTypeLabel(balance: LeaveBalanceSummary): string {
    const key =
      balance.leaveTypeCode === 'CL'
        ? 'dashboard.casualLeave'
        : balance.leaveTypeCode === 'EL'
          ? 'dashboard.earnedLeave'
          : null;
    return key ? this.translate.instant(key) : balance.leaveTypeName;
  }
}
