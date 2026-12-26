import type { Metadata } from 'next'

import { CollegeExplorer } from '@/components/college-explorer'
import { FaqSection } from '@/components/faq-section'
import { getDataMode } from '@/lib/data-source'
import { initialCollegeMap } from '@/lib/map-data'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: '大学生放假查询',
  description:
    '按任意日期查询全国大学的寒假 / 暑假起止时间与剩余天数，地图按「假期中 / 未放假 / 假期结束 / 待核实」着色。',
}

export default async function CollegeHolidayPage() {
  const data = await initialCollegeMap()

  return (
    <>
      <CollegeExplorer
        initial={data}
        dataMode={getDataMode()}
      />
      <FaqSection />
    </>
  )
}
