import { FaqSection } from '@/components/faq-section'
import { SchoolExplorer } from '@/components/school-explorer'
import { getDataMode } from '@/lib/data-source'
import { readCollegeMap, readMapSchools } from '@/lib/map-data'

// 数据来自数据库或 mock 存储，必须每次请求实时取，不能静态化
export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const [schools, college] = await Promise.all([readMapSchools(), readCollegeMap()])

  return (
    <>
      <SchoolExplorer
        schools={schools.rows}
        schoolsAvailable={schools.available}
        collegeHolidays={college.holidays}
        calendarsAvailable={college.calendarsAvailable}
        festivals={college.festivals}
        dataMode={getDataMode()}
      />
      {/* 常见问题放在所有既有区块之后，锚点 id="faq" 供顶栏链接跳转 */}
      <FaqSection />
    </>
  )
}
