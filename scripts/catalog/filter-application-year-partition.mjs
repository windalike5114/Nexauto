import crypto from 'node:crypto';

export function partitionFilterApplicationYears(application, years, candidates) {
  const ordered = [...new Set(years)].sort((a, b) => a - b);
  const groups = [];
  for (const year of ordered) {
    const signature = candidates.map(row => row.years.includes(year) ? 1 : 0).join('');
    const previous = groups.at(-1);
    if (previous && previous.signature === signature && previous.years.at(-1) + 1 === year) previous.years.push(year);
    else groups.push({ signature, years: [year] });
  }
  return groups.map((group, index) => {
    const from = group.years[0], to = group.years.at(-1);
    const key = [application.model_id, application.series_id, application.variant_id, application.powertrain_id, from, to].join('|');
    return { years: group.years, source_application_id: application.application_id,
      application: { ...application, application_id: index === 0 ? application.application_id
        : `ap_${crypto.createHash('sha256').update(key).digest('hex').slice(0, 20)}`,
      year_from: from, year_to: to, canonical_key: key } };
  });
}
