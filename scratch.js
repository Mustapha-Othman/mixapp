import { getPrismaClient } from './src/database.js';
import reportService from './src/main/reportService.js';

async function main() {
    console.log("Fetching getFinancialDashboard...");
    try {
        const dashboard = await reportService.getFinancialDashboard({}, {});
        console.log("Dashboard topRow.todayRevenue:", dashboard.topRow.todayRevenue);
    } catch(err) {
        console.log("Error getting dashboard:", err);
    }

    console.log("\nFetching getDailySalesSummary...");
    try {
        const summary = await reportService.getDailySalesSummary({}, {});
        console.log("Summary salesOverview.totalRevenueIncludingRepairs:", summary.salesOverview.totalRevenueIncludingRepairs);
        console.log("Summary salesOverview.netRevenue:", summary.salesOverview.netRevenue);
        console.log("Summary salesOverview.grossSales:", summary.salesOverview.grossSales);
    } catch(err) {
        console.log("Error getting summary:", err);
    }

    const prisma = await getPrismaClient();
    await prisma.$disconnect();
}
main().catch(console.error);
