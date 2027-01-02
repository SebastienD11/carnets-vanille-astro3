import { calendarFilePaths, sendCalendarFile } from '../../lib/agenda/calendarFiles'

export const getStaticPaths = () => calendarFilePaths('fr')
export const GET = sendCalendarFile
