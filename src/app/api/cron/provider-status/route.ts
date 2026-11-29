import { NextRequest, NextResponse } from 'next/server'
import { apf } from '@/lib/api/football'

export const dynamic = 'force-dynamic'
export const maxDuration = 20

function readStatusSection(value: unknown, keys: string[]) {
  if (!value || typeof value !== 'object') return {}
  const source = value as Record<string, unknown>
  return Object.fromEntries(keys.flatMap((key) => source[key] === undefined ? [] : [[key, source[key]]]))
}

/**
 * Authenticated, zero-quota diagnostic endpoint. It intentionally returns only
 * subscription and request metadata; provider keys and account identity stay
 * inside Vercel.
 */
export async function GET(req: NextRequest) {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const providerStatus = await apf<Record<string, unknown>>('/status', {})
    return NextResponse.json({
      success: true,
      subscription: readStatusSection(providerStatus.subscription, ['plan', 'end', 'active']),
      // Algunos planes reportan limit_day y otros limit. Exponemos ambos para
      // que el cron pueda proteger la cuota sin asumir un tipo de suscripción.
      requests: readStatusSection(providerStatus.requests, ['current', 'limit', 'limit_day']),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown provider status error'
    console.error(`[provider-status] ${message}`)
    return NextResponse.json({ success: false, error: message }, { status: 502 })
  }
}
