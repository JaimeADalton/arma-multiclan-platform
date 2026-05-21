import dotenv from 'dotenv';
import { prisma } from '../config/database';
import { softDeleteMiddleware } from '../middlewares/softDelete';
import { dataHygieneService } from '../services/dataHygiene.service';
import { assertRecentBackup } from '../utils/backupGuard';

dotenv.config();
softDeleteMiddleware(prisma);

const args = process.argv.slice(2);
const wantsReport = args.includes('--report');
const wantsRepair = args.includes('--repair');
const apply = args.includes('--apply');
const forceWithoutBackup = args.includes('--force-without-backup');

async function main() {
  if (wantsRepair) {
    if (apply && !forceWithoutBackup) {
      const backupPath = assertRecentBackup();
      console.error(`Backup reciente verificado: ${backupPath}`);
    }

    const result = await dataHygieneService.repair({ apply });
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  if (wantsReport || args.length === 0) {
    const result = await dataHygieneService.buildReport();
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  throw new Error(
    'Uso: npm run data:hygiene:report | npm run data:hygiene:repair -- --apply'
  );
}

main()
  .catch((error) => {
    console.error(
      JSON.stringify(
        {
          success: false,
          message: error instanceof Error ? error.message : 'Error desconocido',
        },
        null,
        2
      )
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
