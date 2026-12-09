import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { HealthController } from './health/health.controller';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from './prisma/prisma.module';
import { SharedStoreModule } from './common/shared-store/shared-store.module';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { LeadsModule } from './leads/leads.module';
import { DealsModule } from './deals/deals.module';
import { ProposalsModule } from './proposals/proposals.module';
import { AiModule } from './ai/ai.module';
import { EmailModule } from './email/email.module';
import { AuditModule } from './audit/audit.module';
import { NotesModule } from './notes/notes.module';
import { ActivitiesModule } from './activities/activities.module';
import { SitesModule } from './sites/sites.module';
import { GuardsModule } from './guards/guards.module';
import { ShiftsModule } from './shifts/shifts.module';
import { AssignmentsModule } from './assignments/assignments.module';
import { ClientsModule } from './clients/clients.module';
import { ClientAuthModule } from './client-auth/client-auth.module';
import { ClientPortalModule } from './client-portal/client-portal.module';
import { DocumentsModule } from './documents/documents.module';
import { GuardAuthModule } from './guard-auth/guard-auth.module';
import { GuardPortalModule } from './guard-portal/guard-portal.module';
import { IncidentsModule } from './incidents/incidents.module';
import { ReportsModule } from './reports/reports.module';
import { InvoicesModule } from './invoices/invoices.module';
import { InvoiceDisputesModule } from './invoice-disputes/invoice-disputes.module';
import { FinanceModule } from './finance/finance.module';
import { TimesheetsModule } from './timesheets/timesheets.module';
import { RateCardsModule } from './rate-cards/rate-cards.module';
import { AiInsightsModule } from './ai-insights/ai-insights.module';
import { AiMonitoringModule } from './ai-monitoring/ai-monitoring.module';
import { AiGovernanceModule } from './ai-governance/ai-governance.module';
import { BranchesModule } from './branches/branches.module';
import { RolesModule } from './roles/roles.module';
import { EntitlementsModule } from './entitlements/entitlements.module';
import { ApiKeysModule } from './api-keys/api-keys.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { PublicApiModule } from './public-api/public-api.module';
import { IntegrationsModule } from './integrations/integrations.module';
import { CrmConnectorsModule } from './crm-connectors/crm-connectors.module';
import { CallTranscriptionModule } from './call-transcription/call-transcription.module';
import { CallsModule } from './calls/calls.module';
import { ApiDocsModule } from './api-docs/api-docs.module';
import { SessionsModule } from './sessions/sessions.module';
import { BrandingModule } from './branding/branding.module';
import { BillingModule } from './billing/billing.module';
import { PlatformModule } from './platform/platform.module';
import { PlatformAuthModule } from './platform-auth/platform-auth.module';
import { SalesAcceleratorModule } from './sales-accelerator/sales-accelerator.module';
import { PatrolsModule } from './patrols/patrols.module';
import { RfpModule } from './rfp/rfp.module';
import { VendorsModule } from './vendors/vendors.module';
import { VendorPortalModule } from './vendor-portal/vendor-portal.module';
import { FieldPermissionsModule } from './field-permissions/field-permissions.module';
import { ProspectSearchModule } from './prospect-search/prospect-search.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { GuardComplianceModule } from './guard-compliance/guard-compliance.module';
import { GuardPerformanceModule } from './guard-performance/guard-performance.module';
import { EmergencyAlertsModule } from './emergency-alerts/emergency-alerts.module';
import { CommandCenterModule } from './command-center/command-center.module';
import { ClientComplianceModule } from './client-compliance/client-compliance.module';
import { AccountSecurityModule } from './account-security/account-security.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Drives automatic daily-report delivery; see ReportDeliveryScheduler.
    ScheduleModule.forRoot(),
    PrismaModule,
    SharedStoreModule,
    EntitlementsModule,
    RolesModule,
    DashboardModule,
    GuardComplianceModule,
    GuardPerformanceModule,
    EmergencyAlertsModule,
    CommandCenterModule,
    ClientComplianceModule,
    FieldPermissionsModule,
    ApiKeysModule,
    WebhooksModule,
    PublicApiModule,
    IntegrationsModule,
    CrmConnectorsModule,
    CallTranscriptionModule,
    CallsModule,
    ApiDocsModule,
    SessionsModule,
    BrandingModule,
    BillingModule,
    PlatformModule,
    PlatformAuthModule,
    SalesAcceleratorModule,
    ProspectSearchModule,
    UsersModule,
    AuthModule,
    AccountSecurityModule,
    ClientAuthModule,
    ClientPortalModule,
    GuardAuthModule,
    GuardPortalModule,
    BranchesModule,
    IncidentsModule,
    ReportsModule,
    InvoicesModule,
    InvoiceDisputesModule,
    FinanceModule,
    AiInsightsModule,
    AiGovernanceModule,
    AiMonitoringModule,
    TimesheetsModule,
    RateCardsModule,
    LeadsModule,
    DealsModule,
    ProposalsModule,
    AiModule,
    EmailModule,
    AuditModule,
    NotesModule,
    ActivitiesModule,
    SitesModule,
    GuardsModule,
    ShiftsModule,
    AssignmentsModule,
    ClientsModule,
    DocumentsModule,
    PatrolsModule,
    RfpModule,
    VendorsModule,
    VendorPortalModule,
  ],
  controllers: [AppController, HealthController],
  providers: [AppService],
})
export class AppModule {}
