// Static files the Worker reads instead of WordPress. See src/lib/buildDataSource.ts.
import type { APIRoute } from 'astro'
import { buildDataSource, type BuildData } from '../../lib/buildDataSource'

export const getStaticPaths = () => Object.keys(buildDataSource).map((name) => ({ params: { name } }))

export const GET: APIRoute = async ({ params }) => Response.json(await buildDataSource[params.name as keyof BuildData]())
