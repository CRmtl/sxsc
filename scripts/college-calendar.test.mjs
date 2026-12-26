import assert from 'node:assert/strict'
import test from 'node:test'
import { collegeDayState, groupByUniversity } from '../src/lib/holidays.ts'
import { rankSchools, summarizeYear } from '../src/lib/college-ranking.ts'
import { matchesUniversity } from '../src/lib/university-search.ts'

const school = {
  university_name: '甲校', academic_year: '2026-2027',
  winter_start: '2027-01-15', winter_end: '2027-01-31',
  summer_start: '2027-07-01', summer_end: '2027-08-31',
}

test('计算天数包含首尾，日期刚好在起止日仍为假期中', () => {
  assert.equal(collegeDayState(school, '2026-12-26').daysToStart, 20)
  assert.equal(collegeDayState(school, '2027-01-15').status, 'during')
  assert.equal(collegeDayState(school, '2027-01-31').status, 'during')
  assert.equal(collegeDayState(school, '2027-02-01').status, 'after')
  assert.equal(summarizeYear(school).total, 79)
})

test('缺失或倒序的暑假日期不会沿用寒假，也不计入排行与全年总数', () => {
  for (const summer_end of [null, '2027-06-30']) {
    const incomplete = { ...school, summer_end }
    assert.equal(collegeDayState(incomplete, '2027-07-15').status, 'unknown')
    assert.equal(summarizeYear(incomplete).total, null)
    assert.equal(rankSchools([incomplete], 'summer', 'longest').length, 0)
    assert.equal(rankSchools([incomplete], 'winter', 'longest').length, 1)
  }
})

test('跨学年仅采用对应学年校历，仍在假期中的记录优先', () => {
  const next = { ...school, academic_year: '2027-2028', winter_start: '2028-01-01',
    winter_end: '2028-02-15', summer_start: null, summer_end: null }
  const extended = { ...school, summer_end: '2027-09-17' }
  assert.equal(groupByUniversity([school], '2027-12-31')[0].status, 'unknown')
  assert.equal(groupByUniversity([next, school], '2027-12-31')[0].daysToStart, 1)
  assert.equal(groupByUniversity([next, extended], '2027-09-16')[0].status, 'during')
})

test('四种排行的方向正确，相等值并列，后续名次顺延', () => {
  const b = { ...school, university_name: '乙校', winter_start: '2027-01-16', winter_end: '2027-02-01' }
  const c = { ...school, university_name: '丙校', winter_end: '2027-01-28' }
  const ranked = (mode) => rankSchools([c, school, b], 'winter', mode)
  assert.deepEqual(ranked('longest').map((row) => row.rank), [1, 1, 3])
  assert.equal(ranked('shortest')[0].school, c)
  assert.equal(ranked('earliest')[2].school, b)
  assert.equal(ranked('latest')[0].school, b)
})

test('简称、拼音、首字母和英文缩写均可检索，重名简称保留多所高校', () => {
  for (const q of ['川大', 'si chuan da xue', 'SCdx', 'scu']) assert.ok(matchesUniversity('四川大学', q))
  for (const name of ['西南交通大学', '上海交通大学', '西安交通大学']) assert.ok(matchesUniversity(name, '交大'))
  assert.equal(matchesUniversity('四川大学', '哈工大'), false)
})
