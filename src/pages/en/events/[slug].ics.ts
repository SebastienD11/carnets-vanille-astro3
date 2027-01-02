import { calendarFilePaths, sendCalendarFile } from '../../../lib/agenda/calendarFiles'

export const getStaticPaths = () => calendarFilePaths('en')
export const GET = sendCalendarFile
