const STRONG_VOWELS = new Set(['a', 'e', 'o']);
const WEAK_VOWELS = new Set(['i', 'u']);
const ACCENTED_VOWELS = new Set(['á', 'é', 'í', 'ó', 'ú']);
const ALLOWED_ONSET_CLUSTERS = new Set([
  'bl',
  'br',
  'cl',
  'cr',
  'dr',
  'fl',
  'fr',
  'gl',
  'gr',
  'pl',
  'pr',
  'tr'
]);

const UNSTRESSED_MONOSYLLABLES = new Set([
  'el',
  'la',
  'los',
  'las',
  'de',
  'a',
  'en',
  'con',
  'sin',
  'por',
  'al',
  'del',
  'y',
  'e',
  'o',
  'u',
  'ni',
  'si',
  'mas',
  'tan',
  'aun',
  'que',
  'se',
  'me',
  'te',
  'nos',
  'os',
  'mi',
  'tu',
  'su',
  'lo',
  'le',
  'les'
]);

const UNSTRESSED_PREPOSITIONS = new Set([
  'ante',
  'bajo',
  'contra',
  'desde',
  'entre',
  'hacia',
  'hasta',
  'para',
  'sobre'
]);

function isLetter(ch) {
  return /[a-záéíóúüäëïöñ]/i.test(ch);
}

function normalizeBasicVowel(ch) {
  return String(ch ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function isEorI(ch) {
  const normalized = normalizeBasicVowel(ch);
  return normalized === 'e' || normalized === 'i';
}

function isVowelLike(ch, index, word) {
  const lower = ch.toLowerCase();

  if ('aeiouáéíóúüäëïö'.includes(lower)) {
    if (lower === 'u' && isSilentU(word, index)) {
      return false;
    }
    return true;
  }

  if (lower === 'y') {
    return index === word.length - 1;
  }

  return false;
}

function isSilentU(word, index) {
  const current = word[index]?.toLowerCase();
  if (current !== 'u') {
    return false;
  }

  const previous = word[index - 1]?.toLowerCase();
  const next = word[index + 1];
  return (previous === 'g' || previous === 'q') && isEorI(next);
}

function hasWrittenAccent(ch) {
  return ACCENTED_VOWELS.has(String(ch ?? '').normalize('NFC').toLowerCase());
}

function isStrong(ch) {
  return STRONG_VOWELS.has(normalizeBasicVowel(ch));
}

function isWeak(ch) {
  return WEAK_VOWELS.has(normalizeBasicVowel(ch)) || ch.toLowerCase() === 'y';
}

function isAccentedWeak(ch) {
  return ['í', 'ú'].includes(ch.toLowerCase());
}

function sanitizeWord(word) {
  return word
    .normalize('NFC')
    .replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '')
    .toLowerCase();
}

export function extractVowelsForSinalefa(text, options = {}) {
  const normalized = sanitizeWord(String(text ?? ''));

  return [...normalized].filter((ch, index) => {
    if (ch === 'y' && options.rioplatenseY && index === 0 && normalized.length > 1) {
      return false;
    }

    return isVowelLike(ch, index, normalized);
  });
}

function extractLeadingVowelsForSinalefa(text, options = {}) {
  const normalized = sanitizeWord(String(text ?? ''));
  const vowels = [];
  for (let index = 0; index < normalized.length; index += 1) {
    const ch = normalized[index];
    if (ch === 'h') continue;
    if (!isVowelLike(ch, index, normalized)) break;
    if (!(ch === 'y' && options.rioplatenseY && index === 0 && normalized.length > 1)) vowels.push(ch);
  }
  return vowels;
}

function getVowelOpenness(ch) {
  const normalized = normalizeBasicVowel(ch);
  if (normalized === 'a') {
    return 3;
  }
  if (normalized === 'e' || normalized === 'o') {
    return 2;
  }
  if (normalized === 'i' || normalized === 'u' || normalized === 'y') {
    return 1;
  }
  return 0;
}

function isUnstressedVowel(ch) {
  return getVowelOpenness(ch) > 0 && !hasWrittenAccent(ch);
}

export function isTriphthongVowelSequence(vowels) {
  if (vowels.length !== 3) return false;
  const [first, middle, third] = vowels;
  const middleOpenness = getVowelOpenness(middle);
  return isUnstressedVowel(first) && isUnstressedVowel(third) &&
    middleOpenness > getVowelOpenness(first) && middleOpenness > getVowelOpenness(third);
}

// Across a word boundary two vowels can share the peak of aperture
// (e.g. i-o-e in "labio enjuto"). Keep lexical syllabification separate.
function metricVowelGroup(vowels) {
  const [first, middle, last] = vowels;
  const peak = getVowelOpenness(middle);
  const triphthong = isTriphthongVowelSequence(vowels);
  const valid = triphthong || (peak >= 2 && isUnstressedVowel(first) && isUnstressedVowel(last)
    && peak >= getVowelOpenness(first) && peak >= getVowelOpenness(last));
  return { valid, triphthong };
}

export function findSinalefaTriphthongs(lineAnalysis, activeBoundaries, options = {}) {
  const triphthongs = [];
  const trailingVowels = (word) => {
    const original = sanitizeWord(word?.original ?? '');
    const syllable = sanitizeWord(word?.syllables?.at(-1) ?? '');
    const offset = original.length - syllable.length;
    return [...syllable].filter((ch, index) => isVowelLike(ch, offset + index, original));
  };

  for (let index = 0; index < activeBoundaries.length; index += 1) {
    if (!activeBoundaries[index]?.active) {
      continue;
    }

    const words = lineAnalysis.analyses.slice(index, index + 2);
    const vowels = [
      ...trailingVowels(words[0]),
      // A written hiatus stays separate unless the user chooses syneresis.
      ...extractLeadingVowelsForSinalefa(words[1]?.syllables?.[0], options)
    ];

    if (vowels.length === 3) {
      triphthongs.push({
        start: index,
        end: index,
        words,
        vowels,
        ...metricVowelGroup(vowels)
      });
    }
  }

  for (let index = 0; index < activeBoundaries.length - 1; index += 1) {
    if (!activeBoundaries[index]?.active || !activeBoundaries[index + 1]?.active) {
      continue;
    }

    const words = lineAnalysis.analyses.slice(index, index + 3);
    // Both boundaries share a syllable only when the middle word is monosyllabic.
    if (words[1]?.syllableCount !== 1) continue;
    const vowels = [
      ...trailingVowels(words[0]),
      ...extractVowelsForSinalefa(words[1]?.original, options),
      ...extractVowelsForSinalefa(words[2]?.syllables?.[0], options)
    ];

    if (vowels.length === 3) {
      triphthongs.push({
        start: index,
        end: index + 1,
        words,
        vowels,
        ...metricVowelGroup(vowels)
      });
    }
  }

  return triphthongs;
}

export function findAutomaticTriphthongBreaks(lineAnalysis, activeBoundaries, options = {}) {
  return findSinalefaTriphthongs(lineAnalysis, activeBoundaries, options)
    .filter((triphthong) => !triphthong.valid)
    .map((triphthong) => triphthong.end);
}

function sanitizeWordPreserveCase(word) {
  return String(word ?? '')
    .normalize('NFC')
    .replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
}

function mapSyllablesToOriginalCase(inputWord, normalizedSyllables) {
  const source = sanitizeWordPreserveCase(inputWord);
  if (!source || !normalizedSyllables.length) {
    return normalizedSyllables;
  }

  const mapped = [];
  let cursor = 0;

  for (const syllable of normalizedSyllables) {
    const size = syllable.length;
    mapped.push(source.slice(cursor, cursor + size));
    cursor += size;
  }

  return mapped;
}

function isWordToken(token) {
  return /[\p{L}]/u.test(token);
}

function tokenizeConsonantUnits(text, nextVowelChar) {
  const units = [];

  for (let index = 0; index < text.length; ) {
    const pair = text.slice(index, index + 2).toLowerCase();

    if (pair === 'ch' || pair === 'll' || pair === 'rr') {
      units.push({ text: text.slice(index, index + 2), rawLength: 2 });
      index += 2;
      continue;
    }

    if ((pair === 'qu' || pair === 'gu') && isEorI(nextVowelChar)) {
      units.push({ text: text.slice(index, index + 2), rawLength: 2 });
      index += 2;
      continue;
    }

    units.push({ text: text[index], rawLength: 1 });
    index += 1;
  }

  return units;
}

function longestOnsetSuffixLength(text, nextVowelChar) {
  const units = tokenizeConsonantUnits(text, nextVowelChar);
  if (units.length === 0) {
    return 0;
  }

  if (units.length >= 2) {
    const lastTwo = units.slice(-2).map((unit) => unit.text.toLowerCase()).join('');
    if (ALLOWED_ONSET_CLUSTERS.has(lastTwo)) {
      return units.slice(-2).reduce((total, unit) => total + unit.rawLength, 0);
    }
  }

  return units[units.length - 1].rawLength;
}

function getVowelPositions(word) {
  const positions = [];

  for (let index = 0; index < word.length; index += 1) {
    if (isVowelLike(word[index], index, word)) {
      positions.push(index);
    }
  }

  return positions;
}

function canFormDiphthong(word, firstIndex, secondIndex) {
  const first = word[firstIndex];
  const second = word[secondIndex];

  const hasPoeticDiaeresis = (index) => {
    const vowel = word[index]?.toLowerCase();
    if (!['ä', 'ë', 'ï', 'ö', 'ü'].includes(vowel)) return false;
    return !(vowel === 'ü' && word[index - 1]?.toLowerCase() === 'g' && isEorI(word[index + 1]));
  };

  if (hasPoeticDiaeresis(firstIndex) || hasPoeticDiaeresis(secondIndex)) return false;

  for (let index = firstIndex + 1; index < secondIndex; index += 1) {
    if (word[index].toLowerCase() !== 'h') {
      return false;
    }
  }

  if (isAccentedWeak(first) || isAccentedWeak(second)) {
    return false;
  }

  if (isStrong(first) && isStrong(second)) {
    return false;
  }

  return isWeak(first) || isWeak(second);
}

function canFormTriphthong(word, firstIndex, secondIndex, thirdIndex) {
  const first = word[firstIndex];
  const second = word[secondIndex];
  const third = word[thirdIndex];

  for (let index = firstIndex + 1; index < secondIndex; index += 1) {
    if (word[index].toLowerCase() !== 'h') {
      return false;
    }
  }

  for (let index = secondIndex + 1; index < thirdIndex; index += 1) {
    if (word[index].toLowerCase() !== 'h') {
      return false;
    }
  }

  return isTriphthongVowelSequence([first, second, third]);
}

function buildVowelGroups(word) {
  const positions = getVowelPositions(word);
  const groups = [];

  for (let index = 0; index < positions.length; ) {
    const first = positions[index];

    if (
      index + 2 < positions.length &&
      canFormTriphthong(word, positions[index], positions[index + 1], positions[index + 2])
    ) {
      groups.push({ start: first, end: positions[index + 2] });
      index += 3;
      continue;
    }

    if (index + 1 < positions.length && canFormDiphthong(word, positions[index], positions[index + 1])) {
      groups.push({ start: first, end: positions[index + 1] });
      index += 2;
      continue;
    }

    groups.push({ start: first, end: first });
    index += 1;
  }

  return groups;
}

export function normalizeInput(text) {
  return String(text ?? '').replace(/\r\n?/g, '\n').trimEnd();
}

export function splitIntoLines(text) {
  const normalized = normalizeInput(text);
  if (!normalized) {
    return [];
  }

  return normalized.split('\n');
}

export function splitLineIntoWords(line) {
  return getLineWordMatches(line).map((item) => item.word).filter(isWordToken);
}

export function getLineWordMatches(line) {
  const pattern = /[\p{L}]+(?:['’\-][\p{L}]+)*/gu;
  const matches = [];

  for (const match of String(line ?? '').matchAll(pattern)) {
    const word = match[0];
    const start = match.index ?? 0;
    matches.push({
      word,
      start,
      end: start + word.length
    });
  }

  return matches;
}

export function syllabifyWord(inputWord) {
  const word = sanitizeWord(inputWord);
  if (!word) {
    return [];
  }

  if (word.startsWith('trans') && word.length > 5 && isVowelLike(word[5], 5, word)) {
    return ['trans', ...syllabifyWord(word.slice(5))];
  }

  const vowelGroups = buildVowelGroups(word);
  if (vowelGroups.length === 0) {
    return [word];
  }

  const syllables = [];
  let currentStart = 0;

  for (let index = 0; index < vowelGroups.length; index += 1) {
    const group = vowelGroups[index];
    const nextGroup = vowelGroups[index + 1];

    if (!nextGroup) {
      syllables.push(word.slice(currentStart));
      break;
    }

    const gap = word.slice(group.end + 1, nextGroup.start);
    const onsetLength = longestOnsetSuffixLength(gap, word[nextGroup.start]);
    const boundary = nextGroup.start - onsetLength;

    syllables.push(word.slice(currentStart, boundary));
    currentStart = boundary;
  }

  return syllables.filter(Boolean);
}

function findAccentedVowelIndex(word) {
  for (let index = 0; index < word.length; index += 1) {
    if (hasWrittenAccent(word[index])) {
      return index;
    }
  }

  return -1;
}

export function detectStressSyllable(word, syllables) {
  const normalized = sanitizeWord(word);
  if (!normalized || syllables.length === 0) {
    return 0;
  }

  const accentIndex = findAccentedVowelIndex(normalized);
  if (accentIndex !== -1) {
    let cursor = 0;
    for (let index = 0; index < syllables.length; index += 1) {
      const syllable = syllables[index];
      const end = cursor + syllable.length;
      if (accentIndex >= cursor && accentIndex < end) {
        return index;
      }
      cursor = end;
    }
  }

  if (normalized.endsWith('mente') && normalized.length > 5) {
    const baseWord = normalized.slice(0, -5);
    const baseSyllables = syllabifyWord(baseWord);
    if (baseSyllables.length > 0) {
      const baseStressIndex = detectStressSyllable(baseWord, baseSyllables);
      return Math.min(baseStressIndex, Math.max(0, syllables.length - 3));
    }
  }

  if (syllables.length === 1) {
    return 0;
  }

  const ending = normalized.slice(-1);
  const shouldStressPenultimate = ['a', 'e', 'i', 'o', 'u', 'n', 's'].includes(ending);
  return shouldStressPenultimate ? Math.max(0, syllables.length - 2) : syllables.length - 1;
}

export function classifyWordAccentType(syllables, stressIndex) {
  if (syllables.length <= 1) {
    return 'monosílaba';
  }

  const positionFromEnd = syllables.length - 1 - stressIndex;
  if (positionFromEnd === 0) {
    return 'aguda';
  }
  if (positionFromEnd === 1) {
    return 'llana';
  }
  if (positionFromEnd === 2) {
    return 'esdrújula';
  }
  return 'sobreesdrújula';
}

function getSecondaryStressIndicesForMenteAdverb(originalWord, syllables, primaryStressIndex) {
  const normalized = sanitizeWord(originalWord);
  if (!normalized.endsWith('mente')) {
    return [];
  }

  // Most adverbs in -mente keep the adjective stress and add stress on "men".
  const menteSyllableCount = 2;
  if (syllables.length <= menteSyllableCount) {
    return [];
  }

  const secondaryStressIndex = syllables.length - 2;
  if (!Number.isInteger(secondaryStressIndex) || secondaryStressIndex < 0 || secondaryStressIndex >= syllables.length) {
    return [];
  }

  if (secondaryStressIndex === primaryStressIndex) {
    return [];
  }

  return [secondaryStressIndex];
}

export function analyzeWord(inputWord, options = {}) {
  const original = String(inputWord ?? '').trim();
  const normalized = sanitizeWord(original);
  const naturalSyllables = mapSyllablesToOriginalCase(original, syllabifyWord(original));
  const syneresisCandidates = naturalSyllables.slice(0, -1).flatMap((syllable, index) => (
    /[aeiouáéíóúüäëïö]$/i.test(syllable) && /^(?:h)?[aeiouáéíóúüäëïö]/i.test(naturalSyllables[index + 1])
      ? [index]
      : []
  ));
  const forcedBoundaries = new Set((options.syneresis ?? []).filter((index) => syneresisCandidates.includes(index)));
  const syllableParts = [];
  for (let index = 0; index < naturalSyllables.length; index += 1) {
    if (index > 0 && forcedBoundaries.has(index - 1)) {
      syllableParts.at(-1).push(naturalSyllables[index]);
    } else {
      syllableParts.push([naturalSyllables[index]]);
    }
  }
  const syllables = syllableParts.map((parts) => parts.join(''));
  const stressIndex = detectStressSyllable(original, syllables);
  const secondaryStressIndices = getSecondaryStressIndicesForMenteAdverb(original, syllables, stressIndex);
  const accentType = classifyWordAccentType(syllables, stressIndex);

  return {
    original,
    normalized,
    naturalSyllables,
    syllableParts,
    syneresisCandidates,
    syneresisBoundaries: [...forcedBoundaries],
    syllables,
    stressIndex,
    secondaryStressIndices,
    accentType,
    isTonic: syllables.length > 0 && !isUnstressedWord(original),
    syllableCount: syllables.length,
    hasWrittenAccent: findAccentedVowelIndex(normalized) !== -1
  };
}

export function adjustPoeticCount(syllableCount, accentType) {
  if (accentType === 'aguda' || accentType === 'monosílaba') {
    return syllableCount + 1;
  }

  if (accentType === 'esdrújula' || accentType === 'sobreesdrújula') {
    return syllableCount - 1;
  }

  return syllableCount;
}

export function analyzeLine(line, options = {}) {
  const wordMatches = getLineWordMatches(line);
  const words = wordMatches.map((item) => item.word);
  const analyses = words.map((word, wordIndex) => analyzeWord(word, {
    syneresis: options.syneresis?.[wordIndex] ?? []
  }));
  const rawCount = analyses.reduce((total, word) => total + word.syllableCount, 0);
  const lastWord = analyses.at(-1) ?? null;
  // At verse end, the final word carries the obligatory closing accent.
  if (lastWord) lastWord.isTonic = true;
  const accentType = lastWord?.accentType ?? 'llana';
  const poeticCount = adjustPoeticCount(rawCount, accentType);

  const separators = [];
  const boundaries = [];
  let cursor = 0;

  for (let index = 0; index < wordMatches.length - 1; index += 1) {
    const current = wordMatches[index];
    const next = wordMatches[index + 1];
    const separator = String(line ?? '').slice(current.end, next.start);
    separators.push(separator);

    const currentAnalysis = analyses[index];
    const nextAnalysis = analyses[index + 1];
    const boundaryPosition = cursor + currentAnalysis.syllableCount;

    boundaries.push({
      index,
      between: [current.word, next.word],
      separator,
      boundaryPosition,
      strongPause: /[.;:!?¡¿]/.test(separator),
      candidate: isSinalefaCandidate(currentAnalysis, nextAnalysis, options),
      blockedByHemistich: false
    });

    cursor += currentAnalysis.syllableCount;
  }

  return {
    text: line,
    words,
    wordMatches,
    separators,
    boundaries,
    analyses,
    rawCount,
    poeticCount,
    accentType,
    lastWord: lastWord?.original ?? ''
  };
}

export function isPoemQuoteLine(line) {
  return /^\s*>/.test(String(line??''));
}

export function analyzePoem(text, options = {}) {
  const lines = splitIntoLines(text);
  const analyzedLines = lines.flatMap((line, sourceLineIndex) => isPoemQuoteLine(line)?[]:[{
    ...analyzeLine(line, {
      ...options,
      syneresis: options.syneresisOverrides?.[sourceLineIndex] ?? {}
    }),
    sourceLineIndex
  }]);

  return {
    lines: analyzedLines,
    rawCount: analyzedLines.reduce((total, line) => total + line.rawCount, 0),
    poeticCount: analyzedLines.reduce((total, line) => total + line.poeticCount, 0)
  };
}

function startsWithVowelSound(word, options = {}) {
  if (!word) {
    return false;
  }

  const normalized = sanitizeWord(word);
  if (!normalized) {
    return false;
  }

  const first = normalized[0];
  if (first === 'y') {
    return normalized.length === 1 || !options.rioplatenseY;
  }

  if (first === 'h') {
    const second = normalized[1] ?? '';
    return isVowelLike(second, 1, normalized);
  }

  return isVowelLike(first, 0, normalized);
}

function endsWithVowelSound(word) {
  if (!word) {
    return false;
  }

  const normalized = sanitizeWord(word);
  if (!normalized) {
    return false;
  }

  const last = normalized.at(-1) ?? '';
  return isVowelLike(last, normalized.length - 1, normalized);
}

export function isSinalefaCandidate(leftWordAnalysis, rightWordAnalysis, options = {}) {
  if (!leftWordAnalysis || !rightWordAnalysis) {
    return false;
  }

  return endsWithVowelSound(leftWordAnalysis.normalized) && startsWithVowelSound(rightWordAnalysis.normalized, options);
}

export function isUnstressedMonosyllable(word) {
  const normalized = sanitizeWord(word);
  return UNSTRESSED_MONOSYLLABLES.has(normalized);
}

export function isUnstressedPreposition(word) {
  const normalized = sanitizeWord(word);
  return UNSTRESSED_PREPOSITIONS.has(normalized);
}

export function isUnstressedWord(word) {
  return isUnstressedMonosyllable(word) || isUnstressedPreposition(word);
}

export function normalizeValidationWord(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
}

export function normalizeRhymeChunk(value, options = {}) {
  const distinguishSZInRhyme = Boolean(options?.distinguishSZInRhyme);

  const protectedCh = '\uE000';
  const protectedLl = '\uE001';
  const protectedDiaeresisU = '\uE002';
  const protectedConsonantalY = '\uE003';

  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/ch/g, protectedCh)
    .replace(/ll/g, protectedLl)
    .replace(/u\u0308/g, protectedDiaeresisU)
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/c(?=[ei])/g, 'z')
    .replace(/g(?=[ei])/g, 'j')
    .replace(/qu(?=[ei])/g, 'k')
    .replace(/gu(?=[ei])/g, 'g')
    .replace(/c(?!h)/g, 'k')
    .replace(/h/g, '')
    .replace(/v/g, 'b')
    .replace(/y(?=[aeiou])/g, protectedConsonantalY)
    .replace(/y/g, 'i')
    .replace(new RegExp(protectedConsonantalY, 'g'), 'y')
    .replace(new RegExp(protectedLl, 'g'), 'y')
    .replace(new RegExp(protectedCh, 'g'), 'ch')
    .replace(new RegExp(protectedDiaeresisU, 'g'), 'u')
    .replace(/z/g, distinguishSZInRhyme ? 'z' : 's')
    .replace(/[^a-zñ]/g, '');
}

export function findFirstSoundingVowelIndex(text) {
  const chars = String(text ?? '');
  for (let index = 0; index < chars.length; index += 1) {
    const ch = chars[index];
    if (!/[aeiouáéíóúü]/i.test(ch)) {
      continue;
    }

    if (ch.toLowerCase() === 'u') {
      const previous = chars[index - 1]?.toLowerCase();
      const next = chars[index + 1]?.toLowerCase();
      const nextIsEorI = next === 'e' || next === 'i' || next === 'é' || next === 'í';
      if ((previous === 'g' || previous === 'q') && nextIsEorI) {
        continue;
      }
    }

    return index;
  }

  return -1;
}

// La rima empieza en el núcleo de la sílaba tónica, no necesariamente en su
// primera vocal escrita. Por ejemplo, en "sión" la i es semivocal y la ó es
// el núcleo; por eso "pasión" debe compartir la clave "on" con "corazón".
export function findStressedRhymeVowelIndex(text) {
  const chars = String(text ?? '');
  let firstVowelIndex = -1;
  let firstStrongVowelIndex = -1;

  for (let index = 0; index < chars.length; index += 1) {
    const ch = chars[index];
    if (!/[aeiouáéíóúü]/i.test(ch)) {
      continue;
    }

    const lower = ch.toLowerCase();
    if (lower === 'u') {
      const previous = chars[index - 1]?.toLowerCase();
      const next = chars[index + 1]?.toLowerCase();
      const nextIsEorI = next === 'e' || next === 'i' || next === 'é' || next === 'í';
      if ((previous === 'g' || previous === 'q') && nextIsEorI) {
        continue;
      }
    }

    if (firstVowelIndex === -1) {
      firstVowelIndex = index;
    }
    if (hasWrittenAccent(ch)) {
      return index;
    }
    if (firstStrongVowelIndex === -1 && isStrong(lower)) {
      firstStrongVowelIndex = index;
    }
  }

  return firstStrongVowelIndex >= 0 ? firstStrongVowelIndex : firstVowelIndex;
}

function removeUnaccentedWeakDiphthongVowels(text) {
  const source = String(text ?? '');
  const vowelPositions = getVowelPositions(source);
  const ignoredPositions = new Set();

  for (const position of vowelPositions) {
    const vowel = source[position];
    if (!isWeak(vowel) || hasWrittenAccent(vowel)) {
      continue;
    }

    const positionIndex = vowelPositions.indexOf(position);
    const neighbors = [vowelPositions[positionIndex - 1], vowelPositions[positionIndex + 1]];
    if (neighbors.some((neighbor) => {
      if (!Number.isInteger(neighbor) || !isStrong(source[neighbor])) {
        return false;
      }
      return canFormDiphthong(
        source,
        Math.min(position, neighbor),
        Math.max(position, neighbor)
      );
    })) {
      ignoredPositions.add(position);
    }
  }

  return [...source].filter((_, index) => !ignoredPositions.has(index)).join('');
}

function extractNormalizedVowels(value, options = {}) {
  return normalizeRhymeChunk(value, options).replace(/[^aeiou]/g, '');
}

export function getAssonantVowelFromSyllable(syllable, options = {}) {
  const source = String(syllable ?? '');
  const accentedVowel = [...source].find((ch) => hasWrittenAccent(ch));
  if (accentedVowel) {
    return normalizeRhymeChunk(accentedVowel, options);
  }

  const vowels = extractNormalizedVowels(source, options);
  if (!vowels) {
    return '';
  }

  const strong = vowels.match(/[aeo]/g);
  if (strong?.length) {
    return strong[strong.length - 1];
  }

  return vowels[vowels.length - 1];
}

export function buildConsonantRhymeCandidates(rawTail, lastWord, options = {}) {
  const strictKey = normalizeRhymeChunk(rawTail, options);
  if (!strictKey) {
    return ['-'];
  }

  return [strictKey];
}

export function getCanonicalConsonantRhymeKey(rawTail, lastWord, options = {}) {
  const candidates = buildConsonantRhymeCandidates(rawTail, lastWord, options);
  if (!candidates.length) {
    return '-';
  }

  const sorted = [...candidates].sort((left, right) => {
    if (left.length !== right.length) {
      return left.length - right.length;
    }
    return left.localeCompare(right);
  });

  return sorted[0] || '-';
}

export function extractRhymeData(lineAnalysis, options = {}) {
  const lastWord = lineAnalysis?.analyses?.at(-1);
  if (!lastWord || !lastWord.syllables?.length) {
    return {
      consonantKey: '-',
      assonantKey: '-',
      finalWordKey: '-'
    };
  }

  const normalizedWord = String(lastWord.normalized ?? '').normalize('NFC');
  if (!normalizedWord) {
    return {
      consonantKey: '-',
      assonantKey: '-',
      finalWordKey: '-'
    };
  }

  const stressStart = lastWord.syllables
    .slice(0, lastWord.stressIndex)
    .reduce((total, syllable) => total + String(syllable).length, 0);
  const stressSyllable = String(lastWord.syllables[lastWord.stressIndex] ?? '');
  const vowelOffset = findStressedRhymeVowelIndex(stressSyllable);
  const start = stressStart + (vowelOffset >= 0 ? vowelOffset : 0);
  const rawTail = normalizedWord.slice(start);
  const consonantKey = getCanonicalConsonantRhymeKey(rawTail, lastWord, options);
  let stressedTailSyllables = lastWord.syllables.slice(lastWord.stressIndex);
  const accentType = String(lastWord.accentType ?? '');
  if ((accentType === 'esdrújula' || accentType === 'sobreesdrújula') && stressedTailSyllables.length >= 3) {
    stressedTailSyllables = [stressedTailSyllables[0], ...stressedTailSyllables.slice(2)];
  }
  const assonantKey = stressedTailSyllables
    .map((syllable) => getAssonantVowelFromSyllable(syllable, options))
    .join('.') || '-';
  const finalWordKey = normalizeValidationWord(lastWord.original || normalizedWord) || '-';

  return {
    consonantKey,
    assonantKey,
    finalWordKey
  };
}
