import fs from 'node:fs';
import path from 'node:path';
import { compact, engineCode, groupBy } from './partmaster-filter-source.mjs';

export const replayKey = row => [row.make, compact(row.model), row.sample_year_original, row.chassis_original, row.engine].join('|');
const ENDPOINT = 'https://www.partmaster.co.nz/Gears/PartMaster/WebServices/OscarAPIService.asmx/OscarAPI_ModelSearch';

async function queryIdentity(row) {
  const query = { returnField: 'Details', make: row.make === 'MERCEDES-BENZ' ? 'MERCEDES BENZ' : row.make,
    model: row.model, year: String(row.model_year), seriesChassis: row.chassis_original, engine: row.engine };
  const response = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8',
    Origin: 'https://www.partmaster.co.nz', Referer: 'https://www.partmaster.co.nz/PM_UI_Search_VIN/VIN.aspx' },
    body: JSON.stringify(query), signal: AbortSignal.timeout(20000) });
  const text = await response.text();
  if ([403, 429].includes(response.status)) throw new Error(`Partmaster returned HTTP ${response.status}; stopped`);
  let details = [];
  if (response.ok && text) {
    const wrapper = JSON.parse(text);
    details = typeof wrapper.d === 'string' && wrapper.d ? JSON.parse(wrapper.d) : wrapper.d ?? [];
  }
  if (!Array.isArray(details)) details = [details];
  const exact = details.filter(detail => compact(detail.Make) === compact(row.make)
    && engineCode(detail.Engine) === row.engine_code);
  return { key: replayKey(row), fetched_at: new Date().toISOString(), endpoint: ENDPOINT, query,
    source_vehicle_id: row.partmaster_vehicle_id, http_status: response.status,
    status: exact.length === 1 ? 'unique_exact_engine_replay' : 'unresolved', details, exact };
}

async function replay(output) {
  const rows = JSON.parse(fs.readFileSync(path.join(output, 'normalized-filter-rows.json'), 'utf8'));
  const targets = [...groupBy(rows.filter(row => row.partmaster_vehicle_id && !row.vehicle_description), replayKey).values()].map(group => group[0]);
  const file = path.join(output, 'identity-replay.json');
  const results = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
  const done = new Set(results.map(row => row.key));
  for (const row of targets.filter(row => !done.has(replayKey(row)))) {
    try {
      results.push(await queryIdentity(row));
      fs.writeFileSync(file, JSON.stringify(results, null, 2));
      console.log(`${results.length}/${targets.length}: ${row.make} ${row.model} ${results.at(-1).status}`);
      if (results.slice(-3).length === 3 && results.slice(-3).every(result => result.http_status !== 200
        || result.details.length === 0 || result.details.every(detail => !detail))) break;
    } catch (error) {
      fs.writeFileSync(path.join(output, 'identity-replay-error.txt'), String(error));
      throw error;
    }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  await replay(path.resolve(process.argv[2] ?? 'outputs/partmaster-filters-20261030'));
}
