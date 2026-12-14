// Smart formatter to align bars and standardize spacing similar to the Python version.

import { isChordLine, parseChord, TOKEN_RE } from "./chords"

// Words of a bar; a note in parentheses stays one word even with spaces: "F(up high)"
const tokensOf = (bar: string): string[] => bar.match(TOKEN_RE) ?? []

// What can fill a bar besides chords: beat dots, slashes, repeat signs, "N.C."
const BEAT_RE = /^(?:[.\/%~\-–—]+|N\.?C\.?)$/i

interface BarLine {
  // Text before the first bar line, e.g. "Intro :"
  lead: string
  bars: string[][]
  // Text after the last bar line, e.g. "x2"
  tail: string
}

function parseBarLine(line: string): BarLine | null {
  const first = line.indexOf("|")
  if (first < 0) return null
  const chunks = line.slice(first + 1).split("|")
  let tail = chunks.pop()!.trim()
  const bars = chunks.map(tokensOf)
  // A line missing its closing bar line: the text after the last "|" is its last bar
  const tailTokens = tokensOf(tail)
  if (tailTokens.length && tailTokens.every((t) => parseChord(t) || BEAT_RE.test(t))) {
    bars.push(tailTokens)
    tail = ""
  }
  return { lead: line.slice(0, first).trim(), bars, tail }
}

// A line of bars, including bars without chords ("| . . . . |") and lines of numbers
const isBarLine = (line: string) => {
  const t = line.trim()
  return isChordLine(t) || (t.startsWith("|") && t.indexOf("|", 1) > 0)
}

// Bar lines that belong together, as [start, end) line ranges: lines next to each other, ending after a
// line with text after its last bar ("x2") and before a line with a label ("Intro : | ..."), since both mark
// where a phrase starts or ends. Blank lines and section headers end a group too.
function barGroups(lines: string[]): { start: number; end: number; parsed: BarLine[] }[] {
  const groups: { start: number; end: number; parsed: BarLine[] }[] = []
  let i = 0
  while (i < lines.length) {
    if (!isBarLine(lines[i])) {
      i++
      continue
    }
    const start = i
    const parsed: BarLine[] = []
    while (i < lines.length && isBarLine(lines[i])) {
      const line = parseBarLine(lines[i])!
      if (parsed.length && line.lead) break
      parsed.push(line)
      i++
      if (line.tail) break
    }
    groups.push({ start, end: i, parsed })
  }
  return groups
}

// The first line of a group that doesn't have barsPerLine bars although full lines follow it, for each group
// that looks out of step (after a bar was deleted or added, every line below is shifted). At least two full
// lines must follow, so a short line written on purpose ("| . . . . | . . . . |" before the song starts)
// isn't taken for a shift.
const shiftedLine = (parsed: BarLine[], barsPerLine: number) =>
  parsed.findIndex((p, k) => p.bars.length !== barsPerLine && parsed.slice(k + 1).filter((q) => q.bars.length === barsPerLine).length >= 2)

export function unevenBarLines(content: string, barsPerLine = 4): { line: number; bars: number }[] {
  const lines = content.split("\n")
  return barGroups(lines).flatMap(({ start, parsed }) => {
    const i = shiftedLine(parsed, barsPerLine)
    return i < 0 ? [] : [{ line: start + i, bars: parsed[i].bars.length }]
  })
}

// Fills lines with barsPerLine bars again, in order, within each group of bar lines that looks shifted (see
// unevenBarLines). Every other group is left exactly as written, short lines written on purpose included.
export function rewrapBars(content: string, barsPerLine = 4): string {
  const lines = content.split("\n")
  const out: string[] = []
  let next = 0
  for (const { start, end, parsed } of barGroups(lines)) {
    out.push(...lines.slice(next, start))
    next = end
    if (shiftedLine(parsed, barsPerLine) < 0) {
      out.push(...lines.slice(start, end))
      continue
    }
    const bars = parsed.flatMap((p) => p.bars.map((tokens) => tokens.join(" ")))
    const lead = parsed[0].lead
    const tail = parsed[parsed.length - 1].tail
    for (let k = 0; k < bars.length; k += barsPerLine) {
      let line = `| ${bars.slice(k, k + barsPerLine).join(" | ")} |`
      if (k === 0 && lead) line = `${lead} ${line}`
      if (k + barsPerLine >= bars.length && tail) line += ` ${tail}`
      out.push(line)
    }
  }
  out.push(...lines.slice(next))
  return out.join("\n")
}

export class SmartFormatter {
  isChordLine(line: string): boolean {
    return isChordLine(line)
  }

  // Lines up the bars of lines next to each other, and each beat inside the bars:
  // every bar and every beat gets the width of its widest entry
  alignBarsInSection(lines: string[]): string[] {
    const parsed = lines.map(parseBarLine)
    const valid = parsed.filter((p): p is BarLine => p !== null)
    if (!valid.length) return lines

    const leadWidth = Math.max(...valid.map((p) => p.lead.length))
    const maxBars = Math.max(...valid.map((p) => p.bars.length))
    const tokenWidths: number[][] = []
    for (let barIdx = 0; barIdx < maxBars; barIdx++) {
      const widths: number[] = []
      for (const { bars } of valid) {
        ;(bars[barIdx] ?? []).forEach((token, t) => (widths[t] = Math.max(widths[t] ?? 0, token.length)))
      }
      tokenWidths.push(widths)
    }
    const barWidths = tokenWidths.map((widths) => widths.reduce((sum, w) => sum + w, 0) + Math.max(0, widths.length - 1))

    return parsed.map((p, i) => {
      if (!p) return lines[i]
      const lead = leadWidth ? p.lead.padEnd(leadWidth) + " " : ""
      const bars = p.bars.map((tokens, barIdx) => {
        const content = tokens.map((token, t) => token.padEnd(tokenWidths[barIdx][t])).join(" ")
        return ` ${content.padEnd(barWidths[barIdx])} |`
      })
      return `${lead}|${bars.join("")}${p.tail ? " " + p.tail : ""}`
    })
  }

  formatChart(content: string): string {
    // Group runs of chord lines; each run is aligned on its own
    const result: string[] = []
    let section: string[] = []
    const flush = () => {
      if (section.length) result.push(...this.alignBarsInSection(section))
      section = []
    }

    for (const line of content.split("\n")) {
      if (this.isChordLine(line)) {
        section.push(line)
      } else {
        flush()
        result.push(line)
      }
    }
    flush()
    return result.join("\n")
  }
}
