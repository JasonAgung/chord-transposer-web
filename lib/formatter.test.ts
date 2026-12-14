import { rewrapBars, SmartFormatter, unevenBarLines } from './formatter';

const formatter = new SmartFormatter();
const format = (chart: string) => formatter.formatChart(chart);

describe('SmartFormatter', () => {
  it('lines up bars and beats across the lines of a section', () => {
    expect(format('| C . . . | Am7 . . . |\n| Dm7 . G . | C . . . |')).toBe(
      '| C   . . . | Am7 . . . |\n| Dm7 . G . | C   . . . |',
    );
  });

  it('keeps text after the last bar line', () => {
    expect(format('| C . . . | G . . . | x2')).toBe('| C . . . | G . . . | x2');
    expect(format('| C . . . | G . . . | (Repeat 2x)')).toBe('| C . . . | G . . . | (Repeat 2x)');
  });

  it('keeps a label before the first bar line and lines up the bars after it', () => {
    expect(format('Intro : | C . . . | G . . . |\n| Am . . . | F . . . |')).toBe(
      'Intro : | C  . . . | G . . . |\n        | Am . . . | F . . . |',
    );
  });

  it('closes a line that is missing its last bar line', () => {
    expect(format('| C . . . | G . . .\n| Am . . . | F . . . |')).toBe('| C  . . . | G . . . |\n| Am . . . | F . . . |');
  });

  it('spaces a one-bar line like the others', () => {
    expect(format('|C . . .|')).toBe('| C . . . |');
  });

  it('keeps notes in parentheses with their chord', () => {
    expect(format('| C(up) . . . | G . . . |\n| Am . . . | F(soft high) . . . |')).toBe(
      '| C(up) . . . | G            . . . |\n| Am    . . . | F(soft high) . . . |',
    );
  });

  it('gives the same result when run twice', () => {
    const chart = 'Song\nDo = C\n\nVerse :\nIntro : | C . . . | G(up) . . . | x2\n| Am . . . | F . . .\n|C . . .|';
    expect(format(format(chart))).toBe(format(chart));
  });

  it('leaves other lines alone', () => {
    const chart = 'Song\nDo = C\nVerse :\nthese are lyrics | not chords';
    expect(format(chart)).toBe(chart);
  });
});

// Every bar of a chart's bar lines, in order
const barsOf = (chart: string) =>
  chart
    .split('\n')
    .filter((l) => l.trim().startsWith('|'))
    .flatMap((l) => l.split('|').slice(1, -1).map((b) => b.trim().replace(/\s+/g, ' ')));
const barsPerLine = (chart: string) => chart.split('\n').filter((l) => l.trim().startsWith('|')).map((l) => l.split('|').length - 2);

describe('rewrapBars', () => {
  // An imported chart whose first bar was deleted: every line below starts one bar late
  const shifted = `Song
Do = C

| C . Em7 . | F . . . | C . Em7 . |
| F . . . | C . . . | Fmaj7 . . . | Dm7 . G7sus4 . |
| C . . . | C/E . . . | F . . . | C/G . G7 . |
| C . Gm7 C7 | F . G . | Em . Am7 . | Dm7 . G7sus4 . |`;

  it('fills every line with 4 bars again, keeping the bars in order', () => {
    const fixed = rewrapBars(shifted);
    expect(barsPerLine(fixed)).toEqual([4, 4, 4, 3]);
    expect(barsOf(fixed)).toEqual(barsOf(shifted));
    expect(fixed.split('\n')[3]).toBe('| C . Em7 . | F . . . | C . Em7 . | F . . . |');
  });

  it('works within each section, keeps labels and "x2", and leaves tidy sections as written', () => {
    const chart = `Song
Verse :
| C . . . | G . . . | Am . . . |
| F . . . | C . . . | G . . . | C . . . |
| F . . . | C . . . | G . . . | C . . . | x2

Chorus :
|   F . . .   | G . . . | C . . . | C . . . |
| F . . . | G . . . |
Intro : | D | G | A |
| D | G | A | D |
| G | A | D | G |`;
    expect(rewrapBars(chart)).toBe(`Song
Verse :
| C . . . | G . . . | Am . . . | F . . . |
| C . . . | G . . . | C . . . | F . . . |
| C . . . | G . . . | C . . . | x2

Chorus :
|   F . . .   | G . . . | C . . . | C . . . |
| F . . . | G . . . |
Intro : | D | G | A | D |
| G | A | D | G |
| A | D | G |`);
  });

  it('leaves a chart in step unchanged, and short lines written on purpose', () => {
    const chart = 'Song\n| C . . . | G . . . | Am . . . | F . . . |\n| C . . . |\n\n| . . . . | . . . . |\n| D . . . | G . . . | A . . . | D . . . |';
    expect(rewrapBars(chart)).toBe(chart);
  });
});

describe('unevenBarLines', () => {
  it('finds the first short line of a shifted section, once per section', () => {
    const chart = 'Song\n| C | G | Am |\n| F | C | G | C |\n| F | C | G | C |\n| F | G |\n\n| D | G | A | D |\n| D | G |\n| A | D | G | A |\n| A | D | G | A |';
    expect(unevenBarLines(chart)).toEqual([
      { line: 1, bars: 3 },
      { line: 7, bars: 2 },
    ]);
  });

  it('takes a short line followed by fewer than two full lines as written on purpose', () => {
    expect(unevenBarLines('Song\n| . . . . | . . . . |\n| C | G | Am | F |\n| C | G |')).toEqual([]);
  });

  it('accepts a short last line', () => {
    expect(unevenBarLines('Song\n| C | G | Am | F |\n| C |')).toEqual([]);
  });
});

