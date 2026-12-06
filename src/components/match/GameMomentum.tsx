"use client"

import { useCallback, useEffect, useState } from 'react'
import type { MomentumEvent, PressureStats } from '@/lib/match/momentum'

type LiveEvent = MomentumEvent & { icon: string }
type PressureSnapshot = { minute: number; home: number; away: number; capturedAt: string }
type MomentumResponse = {
  available: boolean; status: string; minute: number | null; homeGoals: number; awayGoals: number
  homeTeam: string; awayTeam: string; reason?: string; events?: LiveEvent[]
  stats?: { home: PressureStats; away: PressureStats }; pressure?: { home: number; away: number; available: boolean }
  pressureHistory?: PressureSnapshot[]; cached?: boolean; cachedAt?: string
}

const CACHE_TTL_MS = 5 * 60 * 1000
const BG = '#080e10', CARD = '#0d1e35', BORDER = '#1a2e4a', TEXT = '#e8eaf6', MUTED = '#8ba1bc'
const HOME = '#45d15a', AWAY = '#8b87ff'

function statValue(value: number | null | undefined) { return value === null || value === undefined ? '—' : String(value) }

function TeamLogo({ src, name, color }: { src?: string | null; name: string; color: string }) {
  return src
    ? <img src={src} alt={name} width={38} height={38} style={{ objectFit: 'contain' }} />
    : <div aria-label={name} style={{ width: 36, height: 36, display: 'grid', placeItems: 'center', borderRadius: 99, background: `${color}22`, border: `1px solid ${color}`, color, fontWeight: 900, fontSize: 13 }}>{name.slice(0, 1)}</div>
}

function trendCoordinates(history: PressureSnapshot[], axisEnd: number) {
  const width = 820, height = 154, left = 8, right = 8, middle = height / 2, amplitude = 62
  const x = (minute: number) => left + (Math.min(Math.max(minute, 0), axisEnd) / axisEnd) * (width - left - right)
  const y = (value: number) => middle - (Math.max(-100, Math.min(100, value)) / 100) * amplitude
  const points = history.map((point) => ({ minute: point.minute, value: (point.home - point.away) * 2.5 }))
  const path = (side: 'home' | 'away') => {
    if (!points.length) return ''
    const first = points[0]
    const value = (point: typeof first) => side === 'home' ? Math.max(point.value, 0) : Math.min(point.value, 0)
    return [`M ${x(first.minute)} ${middle}`, `L ${x(first.minute)} ${y(value(first))}`, ...points.slice(1).map((point) => `L ${x(point.minute)} ${y(value(point))}`), `L ${x(points[points.length - 1].minute)} ${middle}`, 'Z'].join(' ')
  }
  return { width, height, middle, x, y, points, homeArea: path('home'), awayArea: path('away') }
}

function StatRow({ label, home, away }: { label: string; home: number | null | undefined; away: number | null | undefined }) {
  const homeValue = home ?? 0, awayValue = away ?? 0, total = homeValue + awayValue
  const homeWidth = total ? Math.round((homeValue / total) * 100) : 50
  return <div style={{ display: 'grid', gridTemplateColumns: '34px minmax(70px, 1fr) 34px', gap: 8, alignItems: 'center' }}>
    <span style={{ color: HOME, textAlign: 'right', fontWeight: 800, fontSize: 12 }}>{statValue(home)}</span>
    <div><div style={{ color: MUTED, textTransform: 'uppercase', letterSpacing: .7, fontSize: 8, textAlign: 'center', marginBottom: 4 }}>{label}</div><div style={{ display: 'flex', overflow: 'hidden', height: 5, borderRadius: 99, background: '#101a20' }}><span style={{ width: `${homeWidth}%`, background: HOME, opacity: home === null || home === undefined ? .25 : 1 }} /><span style={{ flex: 1, background: AWAY, opacity: away === null || away === undefined ? .25 : 1 }} /></div></div>
    <span style={{ color: AWAY, fontWeight: 800, fontSize: 12 }}>{statValue(away)}</span>
  </div>
}

export function GameMomentum({ matchId, lang, homeTeam, awayTeam, homeLogo, awayLogo }: { matchId: string; lang: string; homeTeam: string; awayTeam: string; homeLogo?: string | null; awayLogo?: string | null }) {
  const [data, setData] = useState<MomentumResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const spanish = lang !== 'en'

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    setError(null)
    try {
      const response = await fetch(`/api/match/${matchId}/momentum`)
      const body = await response.json()
      if (!response.ok) throw new Error(body.error === 'MOMENTUM_PRO_REQUIRED'
        ? (spanish ? 'Esta función requiere el plan Pro.' : 'This feature requires the Pro plan.')
        : (body.error ?? (spanish ? 'No se pudo cargar el momentum.' : 'Could not load momentum.')))
      setData(body)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : (spanish ? 'No se pudo cargar el momentum.' : 'Could not load momentum.'))
    } finally { if (!silent) setLoading(false) }
  }, [matchId, spanish])

  // Solo refresca con esta pestaña abierta; la caché compartida evita duplicar
  // llamadas si varios usuarios están mirando el mismo partido.
  useEffect(() => {
    if (!data || !['1H', '2H', 'ET', 'P'].includes(data.status)) return
    const timer = window.setTimeout(() => { void load(true) }, CACHE_TTL_MS + 1200)
    return () => window.clearTimeout(timer)
  }, [data?.cachedAt, data?.status, load])

  const minute = data?.minute ?? 0
  const axisEnd = Math.max(90, minute > 90 ? 120 : 90)
  const history = (data?.pressureHistory ?? []).filter((point) => point.minute >= 0 && point.minute <= axisEnd)
  const chart = trendCoordinates(history, axisEnd)
  const isLive = !!data && ['1H', '2H', 'ET', 'P'].includes(data.status)
  const hasTrend = history.length >= 2
  const currentHome = data?.pressure?.home ?? 50, currentAway = data?.pressure?.away ?? 50
  const difference = currentHome - currentAway
  const leader = Math.abs(difference) < 12 ? null : difference > 0 ? data?.homeTeam ?? homeTeam : data?.awayTeam ?? awayTeam
  const recentEvents = (data?.events ?? []).slice(-5)

  return <section aria-label={spanish ? 'Momentum del partido' : 'Match momentum'} style={{ background: CARD, border: `1px solid ${BORDER}`, borderRadius: 16, overflow: 'hidden' }}>
    <div style={{ padding: '17px 20px', borderBottom: `1px solid ${BORDER}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <div style={{ width: 110, color: isLive ? '#ff7474' : MUTED, fontWeight: 800, fontSize: 10, letterSpacing: 1 }}>{data ? (isLive ? `LIVE · ${minute}'` : data.status === 'FT' ? 'FINAL' : data.status) : '// LIVE'}</div>
      <h2 style={{ color: TEXT, margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: -.4 }}>Match Momentum</h2>
      <button type="button" onClick={() => void load()} disabled={loading} aria-busy={loading} style={{ width: 110, border: 'none', borderRadius: 7, background: loading ? '#1d3540' : '#e5eef3', color: '#081014', fontWeight: 800, fontSize: 11, padding: '9px 10px', cursor: loading ? 'wait' : 'pointer' }}>{loading ? (spanish ? 'Cargando…' : 'Loading…') : data ? (spanish ? 'Actualizar' : 'Refresh') : (spanish ? 'Activar' : 'Load')}</button>
    </div>

    {!data && !loading && !error && <div style={{ padding: 26, color: MUTED, fontSize: 12, lineHeight: 1.65 }}>{spanish ? 'Activa el seguimiento para guardar una lectura de presión real cada cinco minutos mientras este partido esté abierto.' : 'Activate tracking to save a real pressure reading every five minutes while this match is open.'}</div>}
    {loading && <div role="status" style={{ minHeight: 220, display: 'grid', placeItems: 'center', color: MUTED, fontSize: 12 }}>{spanish ? 'Leyendo presión en directo…' : 'Reading live pressure…'}</div>}
    {!loading && error && <div role="alert" style={{ padding: 24, color: '#ff9b9b', fontSize: 12 }}>{error}</div>}
    {!loading && data && !data.available && <div style={{ padding: 24, color: MUTED, fontSize: 12 }}>{data.reason ?? (spanish ? 'El momentum estará disponible cuando comience el partido.' : 'Momentum becomes available when the match starts.')}</div>}

    {!loading && data?.available && <div style={{ padding: '18px 20px 20px', background: BG }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto minmax(0,1fr)', gap: 10, alignItems: 'center', marginBottom: 16 }}><div style={{ color: HOME, textAlign: 'right', fontSize: 13, fontWeight: 800, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{data.homeTeam}</div><div style={{ color: TEXT, fontSize: 22, fontWeight: 900, whiteSpace: 'nowrap' }}>{data.homeGoals} – {data.awayGoals}</div><div style={{ color: AWAY, fontSize: 13, fontWeight: 800, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{data.awayTeam}</div></div>
      <div style={{ display: 'grid', gridTemplateColumns: '48px minmax(0,1fr)', gap: 11, alignItems: 'stretch' }}>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-around', alignItems: 'center', padding: '7px 0' }}><TeamLogo src={homeLogo} name={data.homeTeam} color={HOME} /><TeamLogo src={awayLogo} name={data.awayTeam} color={AWAY} /></div>
        <div style={{ position: 'relative', minWidth: 0, minHeight: 154, borderRadius: 3, overflow: 'hidden', background: '#202424' }}>
          <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 1, background: '#7c7c95', opacity: .45 }} />
          {hasTrend ? <svg role="img" aria-label={spanish ? 'Tendencia real de presión capturada durante el partido' : 'Real pressure trend captured during the match'} viewBox={`0 0 ${chart.width} ${chart.height}`} width="100%" height="154" preserveAspectRatio="none" style={{ display: 'block', position: 'relative' }}><path d={chart.homeArea} fill={HOME} fillOpacity=".88" /><path d={chart.awayArea} fill={AWAY} fillOpacity=".85" />{chart.points.map((point, index) => <circle key={`${point.minute}-${index}`} cx={chart.x(point.minute)} cy={chart.y(point.value)} r="2.2" fill="#f7fbff" opacity=".8" />)}{isLive && <line x1={chart.x(minute)} x2={chart.x(minute)} y1="0" y2={chart.height} stroke="#ff5964" strokeWidth="3" />}</svg> : <div style={{ height: 154, display: 'grid', placeItems: 'center', padding: 18, textAlign: 'center', color: MUTED, fontSize: 11, lineHeight: 1.55 }}>{spanish ? `Primera lectura guardada en el ${minute}'. La curva real aparecerá tras la próxima lectura automática en 5 min.` : `First reading saved at ${minute}'. The real curve appears after the next automatic reading in 5 min.`}</div>}
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 10, margin: '12px 58px 0' }}><div style={{ color: HOME, fontSize: 12, fontWeight: 900, textAlign: 'right' }}>{currentHome}%</div><div style={{ color: MUTED, fontSize: 9, letterSpacing: .7, whiteSpace: 'nowrap' }}>{spanish ? 'PRESIÓN REAL' : 'REAL PRESSURE'}</div><div style={{ color: AWAY, fontSize: 12, fontWeight: 900 }}>{currentAway}%</div></div>
      <div style={{ textAlign: 'center', color: leader ? TEXT : MUTED, fontSize: 11, marginTop: 8, minHeight: 17 }}>{leader ? (spanish ? `${leader} tiene la iniciativa actual` : `${leader} has the current initiative`) : (spanish ? 'Partido equilibrado por ahora' : 'Match balanced for now')}</div>
      <div style={{ borderTop: `1px solid ${BORDER}`, marginTop: 18, paddingTop: 15, display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 18 }}>
        <div><div style={{ color: MUTED, fontSize: 9, letterSpacing: 1, marginBottom: 11 }}>{spanish ? 'SEÑALES EN DIRECTO' : 'LIVE SIGNALS'}</div><div style={{ display: 'grid', gap: 10 }}><StatRow label={spanish ? 'Posesión' : 'Possession'} home={data.stats?.home.possession} away={data.stats?.away.possession} /><StatRow label={spanish ? 'Tiros a puerta' : 'Shots on target'} home={data.stats?.home.shotsOn} away={data.stats?.away.shotsOn} /><StatRow label={spanish ? 'Córners' : 'Corners'} home={data.stats?.home.corners} away={data.stats?.away.corners} /></div></div>
        <div><div style={{ color: MUTED, fontSize: 9, letterSpacing: 1, marginBottom: 11 }}>{spanish ? 'EVENTOS' : 'EVENTS'}</div>{recentEvents.length ? <div style={{ display: 'grid', gap: 7 }}>{recentEvents.map((event, index) => <div key={`${event.minute}-${event.type}-${index}`} style={{ display: 'grid', gridTemplateColumns: 'auto auto minmax(0,1fr)', gap: 7, alignItems: 'center', color: event.team === 'home' ? HOME : event.team === 'away' ? AWAY : MUTED, fontSize: 11 }}><span>{event.icon}</span><strong>{event.minute}'</strong><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{event.player ?? event.detail}</span></div>)}</div> : <div style={{ color: MUTED, fontSize: 11 }}>{spanish ? 'Sin eventos todavía.' : 'No events yet.'}</div>}</div>
      </div>
      <div style={{ color: '#526b88', fontSize: 9, marginTop: 14, textAlign: 'center' }}>{spanish ? 'La curva usa únicamente lecturas de presión confirmadas desde que activaste este partido.' : 'The curve uses only confirmed pressure readings captured since you activated this match.'}</div>
    </div>}
  </section>
}
