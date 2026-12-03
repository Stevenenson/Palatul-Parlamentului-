import { useEffect, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { type Fog, MathUtils, Vector3 } from 'three'
import { ALL_LABELS } from '../../content/city'
import { loadCityData, loadPastData } from '../../state/cityData'
import { cityLabelElements } from '../../state/cityLabels'
import { live, useTour } from '../../state/tour'
import { NARROW_WIDTH } from '../poses'
import { PALACE } from '../palace/massing'
import { type City as CityModel, buildCity } from './buildCity'
import { CHURCHES } from '../../content/churches'
import { type BuiltPlan, buildBuiltPlan } from './buildBuiltPlan'
import { type ChurchMarks, buildChurchMarks } from './buildChurchMarks'
import { type ChurchModels, buildChurches, churchFootprints, churchParts } from './buildChurches'
import { type OldCity, buildOldCity } from './buildOldCity'
import { newerAt, newerTest } from './era'

/** Ceața scenei: aproape de palat ca până acum, mult mai departe cât se vede orașul. */
const FOG_NEAR = [1100, 2700]
const FOG_FAR = [2700, 7200]

const anchor = new Vector3()

/** The label id of each moved church, by its index in `CHURCHES`. */
const CHURCH_IDS = CHURCHES.map((church) => `church-${church.id}`)

/** The width of each label's name, in pixels (0 until it has been measured while visible). */
const widths = ALL_LABELS.map(() => 0)

/** Ce am scris ultima dată în fiecare etichetă, ca să nu atingem pagina când nimic nu s-a mișcat. */
const drawn = ALL_LABELS.map(() => ({ x: -1, y: -1, opacity: -1, side: 'right' as 'left' | 'right' }))

function hideLabel(el: HTMLElement, i: number) {
  if (drawn[i].opacity === 0) return
  drawn[i].opacity = 0
  el.style.visibility = 'hidden'
}

/**
 * Macheta orașului, în prima oprire a turului. Datele se descarcă în paralel cu scena, apoi
 * clădirile se ridică din hârtie; la coborârea spre palat se retrag la loc. Tot aici se așază
 * etichetele reperelor, care sunt elemente din pagină (`ui/Hero.tsx`), și se scrie în pagină
 * variabila `--city`, după care se sting și se aprind textele celor două ecrane.
 */
export function City() {
  const [city, setCity] = useState<CityModel | null>(null)
  /** The eastern strip out to Olari (`strip`), and the main model's own faded edge it replaces (`edge`). */
  const [east, setEast] = useState<{ edge: CityModel; strip: CityModel } | null>(null)
  const [old, setOld] = useState<OldCity | null>(null)
  const [built, setBuilt] = useState<BuiltPlan | null>(null)
  const [marks, setMarks] = useState<ChurchMarks | null>(null)
  const [churches, setChurches] = useState<ChurchModels | null>(null)
  /** "Moved churches": 0..1, eased towards the button's state. */
  const churchesShown = useRef(0)
  const gl = useThree((state) => state.gl)
  /** The red plan of what was built: 0..1, how far it has drawn itself (the button turns it on). */
  const plan = useRef(0)
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const scene = useThree((state) => state.scene)
  /** Cât s-a ridicat macheta de la încărcare: 0..1. */
  const grown = useRef(0)
  const written = useRef(-1)

  useEffect(() => {
    let cancelled = false
    let built: CityModel | null = null
    let pieces: { edge: CityModel; strip: CityModel } | null = null
    let past: OldCity | null = null
    let drawing: BuiltPlan | null = null
    let picked: ChurchMarks | null = null
    let models: ChurchModels | null = null
    // The old neighbourhood is optional: without it, the time journey shows today's city.
    Promise.all([loadCityData(), loadPastData().catch(() => null)])
      .then(([data, before]) => {
        if (cancelled) return
        const test = before ? newerTest(before) : null
        const skip = churchFootprints(data, CHURCHES)
        const skipParts = churchParts(data, CHURCHES)
        built = buildCity(data, test, skip, skipParts, data.main ? 'core' : 'all')
        setCity(built)
        if (data.main) {
          pieces = {
            edge: buildCity(data, test, skip, skipParts, 'edge'),
            strip: buildCity(data, test, skip, skipParts, 'strip'),
          }
          setEast(pieces)
        }
        models = buildChurches(data, CHURCHES)
        setChurches(models)
        picked = buildChurchMarks(CHURCHES)
        setMarks(picked)
        if (before && test) {
          past = buildOldCity(before)
          setOld(past)
          drawing = buildBuiltPlan(data, test, before)
          setBuilt(drawing)
        }
      })
      // Fără datele orașului, prima oprire arată palatul, ca la oprirea următoare.
      .catch(() => {
        live.cityFailed = true
      })
    return () => {
      cancelled = true
      built?.dispose()
      pieces?.edge.dispose()
      pieces?.strip.dispose()
      past?.dispose()
      drawing?.dispose()
      picked?.dispose()
      models?.dispose()
    }
  }, [])

  useEffect(
    () => () => {
      document.documentElement.style.removeProperty('--city')
    },
    [],
  )

  useFrame((frame, delta) => {
    const eastPieces = east
    const fog = scene.fog as Fog | null
    if (fog) {
      fog.near = MathUtils.lerp(FOG_NEAR[0], FOG_FAR[0], live.city)
      fog.far = MathUtils.lerp(FOG_NEAR[1], FOG_FAR[1], live.city)
    }

    if (Math.abs(live.city - written.current) > 0.004 || (live.city !== written.current && live.city % 1 === 0)) {
      written.current = live.city
      document.documentElement.style.setProperty('--city', live.city.toFixed(3))
    }

    if (city) {
      const instant = live.reducedMotion || live.debug
      grown.current = instant ? 1 : Math.min(1, grown.current + Math.min(delta, 0.1) / 1.4)
      const rise = MathUtils.smootherstep(grown.current, 0, 1)
      // Only over the old neighbourhood: once it is gone, the plan has nothing to compare with. It draws
      // itself in over about 1.3 s and goes away faster.
      const wanted = useTour.getState().built && live.era < 0.15 ? 1 : 0
      const dt = Math.min(delta, 0.1)
      if (instant) plan.current = wanted
      else if (wanted > plan.current) plan.current = Math.min(1, plan.current + dt / 1.3)
      else plan.current = Math.max(0, plan.current - dt / 0.35)
      live.plan = plan.current
      const era = old ? newerAt(live.era) : 1
      city.update(live.city * rise, era)
      // The eastern strip, out to Olari, rises only with "Moved churches" on (`churchesShown`, eased below);
      // until then the main model ends on its own soft edge.
      const stripShown = churchesShown.current
      eastPieces?.edge.update(live.city * rise * (1 - stripShown), era)
      eastPieces?.strip.update(live.city * rise * stripShown, era)
      // All six churches stand where they were moved to: they belong to the present, like the newer half.
      churches?.update(live.city * rise * era, stripShown)
      if (old && old.update(live.city * rise, live.era, plan.current)) gl.shadowMap.needsUpdate = true
      built?.update(live.city * rise, plan.current, size.width, size.height)

      // "Moved churches": only on today's city (the button sits there; leaving the stop turns it off).
      const tour = useTour.getState()
      const churchesWanted = tour.churches && live.era > 0.98 ? 1 : 0
      // A steady ramp of 1.2 s: the camera pulls back to the overview with it (eased in `CameraRig`).
      const ramp = dt / 1.2
      churchesShown.current = instant
        ? churchesWanted
        : churchesWanted > churchesShown.current
          ? Math.min(churchesWanted, churchesShown.current + ramp)
          : Math.max(churchesWanted, churchesShown.current - ramp)
      live.churches = churchesShown.current
      marks?.update(churchesShown.current * live.city * rise, tour.church, frame.clock.elapsedTime, instant)
      if (grown.current >= 1 && !live.cityReady) live.cityReady = true
    }

    const shown = city ? MathUtils.smoothstep(live.city * grown.current, 0.75, 1) : 0
    const narrow = size.width <= NARROW_WIDTH
    // Sub titlu, orașul trece pe sub un văl de hârtie (`.cityveil`): acolo etichetele se sting.
    // In the overview of the moved churches the title is hidden: labels may go up to the top bar.
    const top = MathUtils.lerp(Math.min(size.height * 0.46, 420) * 0.78, 76, churchesShown.current)
    // Today's places fade in as the journey reaches today; the old ones only before the demolitions.
    // With the moved churches on, today's landmarks step aside for them; with one open, only its name stays.
    const churchMode = churchesShown.current
    const openChurch = useTour.getState().church
    const today = MathUtils.smoothstep(live.era, 0.85, 1) * (1 - churchMode)
    // While the plan of what was built is on, its own labels replace the old places.
    const reveal = plan.current
    const before = old ? (1 - MathUtils.smoothstep(live.era, 0.04, 0.28)) * (1 - reveal) : 0
    const planned = old ? MathUtils.smoothstep(reveal, 0.5, 1) : 0
    for (let i = 0; i < ALL_LABELS.length; i++) {
      const label = ALL_LABELS[i]
      const el = cityLabelElements[i]
      if (!el) continue
      const when =
        label.era === 'past'
          ? before
          : label.era === 'plan'
            ? planned
            : label.era === 'church'
              ? churchMode * (openChurch === null || CHURCH_IDS[openChurch] === label.id ? 1 : 0)
              : today
      if (shown * when < 0.02 || (narrow && !label.phone)) {
        hideLabel(el, i)
        continue
      }
      const at = (narrow && label.phoneAt) || label.at
      anchor.set(at[0], PALACE.ground + at[1], at[2]).project(camera)
      const x = (anchor.x * 0.5 + 0.5) * size.width
      const y = (-anchor.y * 0.5 + 0.5) * size.height
      // Spre marginile ecranului și spre titlu, eticheta se stinge treptat, nu dispare dintr-odată.
      const edge = MathUtils.smoothstep(Math.min(x, size.width - x), 6, 30)
      const veil = MathUtils.smoothstep(y, top - 12, top + 18) * MathUtils.smoothstep(size.height - y, 8, 32)
      const opacity = shown * when * edge * veil
      if (opacity < 0.02) {
        hideLabel(el, i)
        continue
      }
      const last = drawn[i]
      // Aproape de marginea din dreapta, numele trece în stânga punctului; pragurile diferă la dus și
      // la întors, ca numele să nu sară dintr-o parte în alta când reperul stă chiar pe prag.
      // A name that would run off the right edge goes to the left of its dot (its width is measured once).
      if (!widths[i]) widths[i] = (el.querySelector('.citylabel__name') as HTMLElement | null)?.offsetWidth ?? 0
      const overflows = x + 16 + widths[i] > size.width - 8
      const side = overflows || x > size.width * 0.66 ? 'left' : x < size.width * 0.54 ? 'right' : last.side
      if (side !== last.side || el.dataset.side === undefined) {
        last.side = side
        el.dataset.side = side
      }
      if (last.opacity === 0 || last.opacity === -1) el.style.visibility = 'visible'
      // Capătul (complet vizibilă) se scrie mereu, altfel eticheta ar rămâne la 0,99.
      if (opacity !== last.opacity && (Math.abs(opacity - last.opacity) > 0.01 || opacity === 1)) {
        last.opacity = opacity
        el.style.opacity = opacity.toFixed(2)
      }
      if (Math.abs(x - last.x) > 0.5 || Math.abs(y - last.y) > 0.5) {
        last.x = x
        last.y = y
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
      }
    }
  })

  return (
    <>
      {city && <primitive object={city.group} />}
      {east && <primitive object={east.edge.group} />}
      {east && <primitive object={east.strip.group} />}
      {old && <primitive object={old.group} />}
      {built && <primitive object={built.group} />}
      {churches && <primitive object={churches.group} />}
      {marks && <primitive object={marks.group} />}
    </>
  )
}
