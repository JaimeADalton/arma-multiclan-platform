import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const source = readFileSync(new URL('../src/utils/communicationChart.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ES2022,
    target: ts.ScriptTarget.ES2022,
  },
});

const tempDir = mkdtempSync(join(tmpdir(), 'communication-chart-'));
const tempFile = join(tempDir, 'communicationChart.mjs');
writeFileSync(tempFile, compiled.outputText, 'utf8');

try {
  const { buildCommunicationChart } = await import(pathToFileURL(tempFile).href);
  const chart = buildCommunicationChart(
    {
      squads: [
        {
          id: 'command',
          name: 'Mando "HQ" & <Central>\nPrincipal',
          order: 1,
          eventId: 'event-1',
          frequency: '50.00\r\nMain',
          isCommand: true,
          parentSquadId: null,
          parentFrequency: null,
          slots: [],
          createdAt: '2026-05-20T00:00:00.000Z',
        },
        {
          id: 'alpha',
          name: 'Alpha | Recon',
          order: 2,
          eventId: 'event-1',
          frequency: '41.00\tTAC',
          isCommand: false,
          parentSquadId: 'command',
          parentFrequency: '51.00 | Long Range',
          slots: [],
          createdAt: '2026-05-20T00:00:00.000Z',
        },
      ],
    },
    'light'
  );

  assert.match(chart.definition, /Mando &quot;HQ&quot; &amp; &lt;Central&gt; Principal/);
  assert.match(chart.definition, /INT 50\.00 Main/);
  assert.match(chart.definition, /Alpha &#124; Recon/);
  assert.match(chart.definition, /\|ENLACE 51\.00 &#124; Long Range\|/);
  assert.doesNotMatch(chart.definition, /[\u0000-\u0009\u000B-\u001F\u007F]/);
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
