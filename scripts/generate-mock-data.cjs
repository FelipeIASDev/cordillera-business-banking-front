const { writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { generateBankingData } = require('../out-tsc/mock-data/mocks/data.js');

const data = generateBankingData();
const output = resolve(__dirname, '../out-tsc/mock-data/banking-data.json');
writeFileSync(output, JSON.stringify({
  accounts: data.accounts,
  movements: Object.fromEntries(data.movements),
}), 'utf8');
console.log(`Synthetic banking data written to ${output}`);
for (const [accountId, movements] of data.movements) {
  console.log(`${accountId}: ${movements.length} movements`);
}
