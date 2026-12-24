import test from 'node:test';
import assert from 'node:assert/strict';
import { dateFmt, money, shortMoney, statusLabel } from '../utils/format.ts';

test('formats public budget and analytical status consistently',()=>{assert.match(money(1000),/1,000/);assert.equal(shortMoney(25000000),'₹2.5 Cr');assert.equal(statusLabel('AT_RISK'),'At Risk')});
test('handles missing date without inventing a completion value',()=>{assert.equal(dateFmt(undefined),'—')});
