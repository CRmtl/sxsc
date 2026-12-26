import { summarizeYear } from '@/lib/college-ranking'
import type { HolidayWindow } from '@/lib/holidays'
import { PUBLISHED_CALENDARS } from '@/lib/published-calendars'

// A single, prebuilt document. No Next runtime, fonts, map tiles or API calls.
// Keep the complete table readable even if all scripts are disabled.
export const dynamic = 'force-static'

function escape(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}

function periodCell(period?: HolidayWindow) {
  if (!period) return '<td class="muted">待核实</td>'
  return `<td><b>${period.days} 天</b><br><time datetime="${escape(period.start)}">${escape(period.start.slice(5))}</time> 至 <time datetime="${escape(period.end)}">${escape(period.end.slice(5))}</time></td>`
}

export function GET() {
  const years = [...new Set(PUBLISHED_CALENDARS.map((row) => row.academic_year))].sort().reverse()
  const rows = [...PUBLISHED_CALENDARS].sort((a, b) =>
    b.academic_year.localeCompare(a.academic_year) || a.university_name.localeCompare(b.university_name, 'zh-CN'),
  ).map((row) => {
    const { winter, summer } = summarizeYear(row)
    const location = row.province === row.city ? row.city : row.province + ' · ' + row.city
    const source = row.source_url && /^https?:\/\//i.test(row.source_url)
      ? `<a href="${escape(row.source_url)}" rel="noreferrer" target="_blank">校历原文 ↗</a>` : ''
    return `<tr><th scope="row">${escape(row.university_name)}<small>${escape(location)}</small>
      ${years.length > 1 ? `<small>${escape(row.academic_year)} 学年</small>` : ''}
      <details><summary>说明与来源</summary><div>${escape(row.note ?? '')} ${source}</div></details></th>
      ${periodCell(winter)}${periodCell(summer)}</tr>`
  })
  return new Response(`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>轻量版校历 · 上学时长</title><link rel="icon" href="data:,">
<style>
*{box-sizing:border-box}body{margin:auto;max-width:860px;color:#152541;background:#f5f8fd;font:15px/1.55 system-ui,sans-serif;padding:20px 14px}
a,summary{color:#1d55cb;text-decoration:none}a:hover,summary:hover{text-decoration:underline}
nav,form{display:flex;gap:12px;align-items:center;justify-content:space-between;font-size:14px}
h1{margin:24px 0 4px;font-size:26px}p{margin:0 0 16px}small,.muted,p,output{color:#526782;font-weight:400}
form{margin:14px 0}input{border:1px solid #c8d5e9;padding:10px 12px;min-width:0;flex:1;border-radius:9px;font-size:16px}
table{width:100%;border-spacing:0;table-layout:fixed;font-variant-numeric:tabular-nums;background:white;border:1px solid #dbe4f0;border-radius:12px}
th,td{width:29%;padding:14px 12px;text-align:left;border-bottom:1px solid #e6ebf4;vertical-align:top;overflow-wrap:anywhere}
th:first-child{width:42%}thead th{background:#e7efff;color:#214b99;position:sticky;top:0}small,details{display:block;margin-top:3px;font-size:13px}details{font-weight:400}summary{cursor:pointer}
details div{margin-top:7px}td{font-size:13px;color:#526782}td b{font-size:17px;color:#152541}tr:last-child>*{border:0}
[hidden]{display:none}#empty{padding:22px;text-align:center}
@media(max-width:500px){body{padding:14px 8px;font-size:14px}h1{font-size:22px}th,td{padding:11px 5px}td,small,details{font-size:12px}td b{font-size:15px}th:first-child{width:40%}td{width:30%}}
</style></head>
<body><nav><a href="/college-holiday">← 大学放假地图</a><a href="/universities">全国高校名录 ↗</a></nav>
<main><h1>高校寒暑假 · 轻量版</h1>
<p>${years.length === 1 ? escape(years[0]) + ' 学年 · ' : ''}${rows.length} 条公开校历，天数含首尾两天。点开学校说明可查看校区差异和原始出处。</p>
<form hidden role="search"><input type="search" aria-label="按校名或地区搜索" placeholder="输入校名、省份或城市" maxlength="60"><output aria-live="polite"></output></form>
<noscript><p>可用浏览器的“在页面中查找”搜索学校。</p></noscript>
<table><thead><tr><th scope="col">学校及地区</th><th scope="col">寒假</th><th scope="col">暑假</th></tr></thead><tbody>${rows.join('')}</tbody></table>
<p id="empty" hidden>没有匹配的校历，请试试校名中的几个字。</p></main>
<script>
const form = document.querySelector('form')
const search = form.querySelector('input')
const rows = Array.from(document.querySelectorAll('tbody tr'))
function filter() {
  const keyword = search.value.trim().toLowerCase()
  let count = 0
  for (const row of rows) {
    const school = row.cells[0]
    row.hidden = !(school.firstChild.textContent + school.querySelector('small').textContent).toLowerCase().includes(keyword)
    if (!row.hidden) count++
  }
  form.querySelector('output').textContent = count + ' / ' + rows.length
  document.getElementById('empty').hidden = count > 0
}
form.onsubmit = function(event) { event.preventDefault(); filter() }
search.addEventListener('input', filter)
filter()
form.hidden = false
</script></body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
}
