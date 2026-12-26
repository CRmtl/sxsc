import { FaqSection } from '@/components/faq-section'
import { SchoolExplorer } from '@/components/school-explorer'
import { getDataMode } from '@/lib/data-source'
import { initialCollegeMap, readMapSchools } from '@/lib/map-data'

export default async function HomePage() {
  const dataMode = getDataMode()
  const college = await initialCollegeMap()
  const schools = dataMode === 'mock' ? (await readMapSchools()).rows : []

  return (
    <>
      <SchoolExplorer
        initialSchools={schools}
        initialCollege={college}
        dataMode={dataMode}
      />
      {/* 常见问题放在所有既有区块之后，锚点 id="faq" 供顶栏链接跳转 */}
      <FaqSection />
    </>
  )
}
