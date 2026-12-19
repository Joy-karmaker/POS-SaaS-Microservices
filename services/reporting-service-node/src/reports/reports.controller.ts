import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ReportsService } from './reports.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

@UseGuards(JwtAuthGuard)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('daily-sales')
  dailySales(@CurrentUser() user: any, @Query('date') date?: string) {
    if (!user?.tenant_id) {
      return [];
    }
    return this.reportsService.getDailySales(user.tenant_id, date);
  }

  @Get('summary')
  summary(@CurrentUser() user: any) {
    if (!user?.tenant_id) {
      return { tenant_id: null, total_sales: 0, total_orders: 0, days: 0 };
    }
    return this.reportsService.getSummary(user.tenant_id);
  }

}
