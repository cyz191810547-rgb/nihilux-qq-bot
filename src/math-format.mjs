const MAX_FORMULA_LENGTH = 16384;
const MAX_DEPTH = 32;
const MAX_STEPS = 20000;
const PLACEHOLDER = '［公式需图片显示］';
const SYMBOLS = Object.freeze({
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ',
  iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', varpi: 'ϖ', rho: 'ρ', varrho: 'ϱ',
  sigma: 'σ', varsigma: 'ς', tau: 'τ', upsilon: 'υ', phi: 'ϕ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  cdot: '·', times: '×', div: '÷', pm: '±', mp: '∓', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠',
  approx: '≈', equiv: '≡', sim: '∼', simeq: '≃', propto: '∝', infty: '∞', partial: '∂', nabla: '∇',
  in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', supset: '⊃', supseteq: '⊇', cup: '∪', cap: '∩', emptyset: '∅',
  forall: '∀', exists: '∃', to: '→', rightarrow: '→', leftarrow: '←', leftrightarrow: '↔', Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔',
  mapsto: '↦', angle: '∠', perp: '⊥', parallel: '∥', ell: 'ℓ', hbar: 'ℏ', circ: '∘', degree: '°', ldots: '…', cdots: '⋯',
  lbrace: '{', rbrace: '}', langle: '⟨', rangle: '⟩', lvert: '|', rvert: '|', vert: '|', Vert: '‖', lVert: '‖', rVert: '‖',
});
const OPERATORS = Object.freeze({ int: '∫', iint: '∬', iiint: '∭', oint: '∮', sum: '∑', prod: '∏', lim: 'lim' });
const FUNCTIONS = new Set(['sin','cos','tan','cot','sec','csc','arcsin','arccos','arctan','sinh','cosh','tanh','log','ln','exp','min','max','det']);
const ENVIRONMENTS = new Set(['aligned','align','align*','gathered','gather','gather*','split','equation','equation*']);
const SPACING = new Set(['quad','qquad','enspace','thinspace']);
const STYLES = new Set(['displaystyle','textstyle','scriptstyle','scriptscriptstyle']);
const DELIMITER_SIZES = new Set(['big','Big','bigg','Bigg','bigl','bigr','bigm','Bigl','Bigr','Bigm','biggl','biggr','biggm','Biggl','Biggr','Biggm']);
// Recognize these even with TeX's single-token arguments, then leave their layout to
// the renderer. Treating an unknown accent as prose would leak raw commands to QQ.
const RENDER_COMMANDS = new Set(['not','hat','widehat','check','tilde','widetilde','acute','grave','breve','dot','ddot','dddot','ddddot',
  'bar','vec','overline','underline','overbrace','underbrace','overrightarrow','overleftarrow','overleftrightarrow',
  'underrightarrow','underleftarrow','overset','underset','stackrel','binom','dbinom','tbinom','substack','boxed',
  'cancel','bcancel','xcancel','color','textcolor','mathbf','mathit','mathsf','mathtt','mathcal','mathscr','mathfrak',
  'boldsymbol','bm','phantom','hphantom','vphantom','Re','Im','prime','aleph','therefore','because','dots','cdotp','ldotp']);
const UNSAFE = new Set(['input','include','includegraphics','write','openout','read','catcode','csname','def','gdef','edef','xdef','newcommand','renewcommand','usepackage','documentclass']);
const SUP = Object.fromEntries(Array.from('0123456789+-=()').map((c, i) => [c, Array.from('⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾')[i]]));
Object.assign(SUP, { a:'ᵃ',b:'ᵇ',c:'ᶜ',d:'ᵈ',e:'ᵉ',f:'ᶠ',g:'ᵍ',h:'ʰ',i:'ⁱ',j:'ʲ',k:'ᵏ',l:'ˡ',m:'ᵐ',n:'ⁿ',o:'ᵒ',p:'ᵖ',r:'ʳ',s:'ˢ',t:'ᵗ',u:'ᵘ',v:'ᵛ',w:'ʷ',x:'ˣ',y:'ʸ',z:'ᶻ', '∘':'°' });
SUP['−'] = '⁻';
const SUB = Object.fromEntries(Array.from('0123456789+-=()').map((c, i) => [c, Array.from('₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎')[i]]));
Object.assign(SUB, { a:'ₐ',e:'ₑ',h:'ₕ',i:'ᵢ',j:'ⱼ',k:'ₖ',l:'ₗ',m:'ₘ',n:'ₙ',o:'ₒ',p:'ₚ',r:'ᵣ',s:'ₛ',t:'ₜ',u:'ᵤ',v:'ᵥ',x:'ₓ' });
SUB['−'] = '₋';
const literal = (text, atomic = true) => ({ text, atomic });
const join = nodes => nodes.map(node => node.text).join('');

class MathIssue extends Error {
  constructor(code, position, command) { super(code); this.code = code; this.position = position; this.command = command; }
}

class Parser {
  constructor(source, display) {
    this.source = source; this.i = 0; this.steps = 0; this.display = display; this.alignment = 0;
    this.stats = { fractions: 0, roots: 0, operators: 0, scripts: 0, lines: 0, nestedFraction: false };
  }
  fail(code, command) { throw new MathIssue(code, this.i, command); }
  step(depth) { if (++this.steps > MAX_STEPS || depth > MAX_DEPTH) this.fail('math_complexity_limit'); }
  spaces() { while (/\s/.test(this.source[this.i] || '') && this.i < this.source.length) this.i++; }
  rawGroup(depth) {
    this.step(depth); this.spaces();
    if (this.source[this.i++] !== '{') this.fail('missing_argument');
    const start = this.i; let level = 1;
    while (this.i < this.source.length) {
      this.step(depth + level);
      const c = this.source[this.i++];
      if (c === '\\' && /[{}]/.test(this.source[this.i] || '')) { this.i++; continue; }
      if (c === '{') level++;
      if (c === '}' && --level === 0) return this.source.slice(start, this.i - 1);
    }
    this.fail('unclosed_group');
  }
  argument(depth) {
    this.step(depth); this.spaces();
    if (this.i >= this.source.length) this.fail('missing_argument');
    let nodes;
    if (this.source[this.i] === '{') { this.i++; nodes = this.sequence(depth + 1, '}'); }
    else {
      if (!/[A-Za-z0-9\\\u0370-\u03ff]/.test(this.source[this.i])) this.fail('missing_argument');
      nodes = [this.atom(depth + 1)];
    }
    const text = join(nodes).trim();
    if (!text) this.fail('empty_argument');
    return { text, atomic: nodes.length === 1 && nodes[0].atomic };
  }
  textArgument(depth) {
    const raw = this.rawGroup(depth + 1);
    let out = '';
    for (let i = 0; i < raw.length; i++) {
      if (raw[i] === '\\') {
        const next = raw[++i];
        if (!next || !'{}_%$#& '.includes(next)) this.fail('unsupported_text_command', raw.slice(i).match(/^[A-Za-z]+/)?.[0]);
        out += next;
      } else {
        if ('{}$'.includes(raw[i])) this.fail('unsupported_text_group');
        out += raw[i];
      }
    }
    return literal(out, /^[\p{L}\p{N}]+$/u.test(out));
  }
  delimiter(depth) {
    this.step(depth); this.spaces();
    if (this.source[this.i] === '.') { this.i++; return literal(''); }
    if ('()[]|'.includes(this.source[this.i] || '\u0000')) return literal(this.source[this.i++]);
    if (this.source[this.i] === '\\') {
      this.i++;
      if ('{}'.includes(this.source[this.i] || '\u0000')) return literal(this.source[this.i++]);
      const name = /^[A-Za-z]+/.exec(this.source.slice(this.i))?.[0];
      if (name && ['lbrace','rbrace','langle','rangle','lvert','rvert','vert','Vert','lVert','rVert'].includes(name)) {
        this.i += name.length; return literal(SYMBOLS[name]);
      }
    }
    this.fail('unsupported_delimiter');
  }
  atom(depth) {
    this.step(depth);
    const at = this.i, c = this.source[this.i++];
    if (c === undefined) this.fail('missing_argument');
    if (c === '{') {
      const nodes = this.sequence(depth + 1, '}');
      const visible = nodes.filter(node => node.text.trim());
      if (visible.length !== 1) this.fail('ambiguous_group');
      return literal(join(nodes), visible[0].atomic);
    }
    if (c === '}') this.fail('unexpected_group_end');
    if (c === '&') { if (!this.alignment) this.fail('unsupported_alignment'); return literal(' '); }
    if (c === '%' || c === '$' || c === '^' || c === '_') this.fail('unexpected_math_token');
    if (c !== '\\') {
      const point = String.fromCodePoint(this.source.codePointAt(at));
      this.i = at + point.length; return literal(point === '-' ? '−' : point);
    }
    if (this.source[this.i] === '\\') {
      this.i++; if (!this.display && !this.alignment) this.fail('unsupported_linebreak');
      if (this.source[this.i] === '[') this.fail('unsupported_row_spacing');
      this.stats.lines++; return literal('\n');
    }
    const single = this.source[this.i];
    if (single && '{}_%$#&'.includes(single)) { this.i++; return literal(single); }
    if (single && ',;: !'.includes(single)) { this.i++; return literal(single === '!' ? '' : ' '); }
    const name = /^[A-Za-z]+/.exec(this.source.slice(this.i))?.[0];
    if (!name) this.fail('unsupported_command');
    this.i += name.length;
    if (Object.hasOwn(SYMBOLS, name)) return literal(SYMBOLS[name]);
    if (Object.hasOwn(OPERATORS, name)) { this.stats.operators++; return { ...literal(OPERATORS[name]), large: true }; }
    if (FUNCTIONS.has(name)) return literal(name);
    if (SPACING.has(name)) return literal(' ');
    if (STYLES.has(name)) return literal('');
    if (name === 'left' || name === 'right' || DELIMITER_SIZES.has(name)) return this.delimiter(depth);
    if (['frac','dfrac','tfrac'].includes(name)) {
      this.stats.fractions++;
      const before = this.stats.fractions;
      const numerator = this.argument(depth + 1), denominator = this.argument(depth + 1);
      if (this.stats.fractions > before) this.stats.nestedFraction = true;
      return literal(`((${numerator.text})/(${denominator.text}))`);
    }
    if (name === 'sqrt') {
      this.stats.roots++; this.spaces();
      let degree = null;
      if (this.source[this.i] === '[') { this.i++; degree = join(this.sequence(depth + 1, ']')).trim(); if (!degree) this.fail('empty_root_degree'); }
      const value = this.argument(depth + 1).text;
      return literal(degree === null || degree === '2' ? `√(${value})` : degree === '3' ? `∛(${value})`
        : degree === '4' ? `∜(${value})` : `root[${degree}](${value})`, false);
    }
    if (['mathrm','mathnormal'].includes(name)) return this.argument(depth + 1);
    if (['text','textrm','textnormal','operatorname'].includes(name)) return this.textArgument(depth + 1);
    if (name === 'mathbb') {
      const value = this.rawGroup(depth + 1), mapped = { R:'ℝ',N:'ℕ',Z:'ℤ',Q:'ℚ',C:'ℂ',P:'ℙ',H:'ℍ' }[value];
      if (!mapped) this.fail('unsupported_alphabet', name);
      return literal(mapped);
    }
    if (name === 'begin') {
      const environment = this.rawGroup(depth + 1);
      if (!ENVIRONMENTS.has(environment)) this.fail('unsupported_environment', environment);
      const aligned = !environment.startsWith('equation');
      if (aligned) this.alignment++;
      const value = join(this.sequence(depth + 1, null, environment));
      if (aligned) { this.alignment--; this.stats.lines++; }
      return literal(value, false);
    }
    this.fail(UNSAFE.has(name) ? 'unsafe_command' : 'unsupported_command', name);
  }
  suffix(node, depth) {
    let sub, sup;
    while (true) {
      const saved = this.i; this.spaces(); let limits = false;
      const layout = /^\\(?:no)?limits(?![A-Za-z])/.exec(this.source.slice(this.i));
      if (layout) {
        if (!node.large) this.fail('unsupported_limits'); this.i += layout[0].length; this.spaces(); limits = true;
      }
      const kind = this.source[this.i];
      if (kind !== '^' && kind !== '_') { if (!limits) this.i = saved; break; }
      this.i++; this.stats.scripts++;
      if (kind === '^' ? sup !== undefined : sub !== undefined) this.fail('duplicate_script');
      const value = this.argument(depth + 1).text;
      if (kind === '^') sup = value; else sub = value;
    }
    if (sub === undefined && sup === undefined) return node;
    const script = (value, map, marker) => value === undefined ? '' : Array.from(value).every(c => Object.hasOwn(map, c))
      ? Array.from(value).map(c => map[c]).join('') : `${marker}(${value})`;
    return literal(`${node.atomic ? node.text : `(${node.text})`}${script(sub, SUB, '_')}${script(sup, SUP, '^')}`, true);
  }
  sequence(depth = 0, end = null, environment = null) {
    this.step(depth); const nodes = [];
    while (this.i < this.source.length) {
      this.step(depth);
      if (end && this.source[this.i] === end) { this.i++; return nodes; }
      if (this.source.startsWith('\\end{', this.i)) {
        this.i += 4; const name = this.rawGroup(depth + 1);
        if (name !== environment) this.fail('mismatched_environment', name);
        return nodes;
      }
      if (/\s/.test(this.source[this.i])) { nodes.push(literal(this.source[this.i++])); continue; }
      if (this.source[this.i] === '^' || this.source[this.i] === '_') this.fail('script_without_base');
      const node = this.atom(depth + 1);
      if (node.text) nodes.push(this.suffix(node, depth + 1));
    }
    if (end || environment) this.fail('unclosed_group');
    return nodes;
  }
}

function fences(text) {
  const result = []; let open = null;
  for (const match of text.matchAll(/[^\n]*\n|[^\n]+$/g)) {
    const line = match[0].replace(/\r?\n$/, ''), marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (!marker) continue;
    if (!open) open = { start: match.index, bodyStart: match.index + match[0].length, marker: marker[1],
      math: /^(?:math|latex|tex)$/i.test(marker[2].trim()) };
    else if (marker[1][0] === open.marker[0] && marker[1].length >= open.marker.length && !marker[2].trim()) {
      result.push({ ...open, bodyEnd: match.index, end: match.index + line.length, closed: true }); open = null;
    }
  }
  if (open) result.push({ ...open, bodyEnd: text.length, end: text.length, closed: false });
  return result;
}

function escaped(text, at) { let n = 0; while (at > 0 && text[--at] === '\\') n++; return n % 2 === 1; }
function closing(text, token, from) {
  let at = from;
  while ((at = text.indexOf(token, at)) !== -1) { if (!escaped(text, at)) return at; at += token.length; }
  return -1;
}
function inlineDollar(body, after) {
  if (!body.trim() || /[\r\n]/.test(body) || /^\d/.test(after)) return false;
  if (/\\[A-Za-z]+/.test(body)) return true;
  if (/[\p{Script=Han}，。；：]/u.test(body)) return false;
  if (/\b[A-Za-z]{3,}\s+[A-Za-z]{2,}\b/.test(body) || /^\s*\d[\d.,]*\s+[A-Za-z]/.test(body)) return false;
  return /^[\s\p{L}\p{N}{}()[\]+\-*/^_=<>|.,!]+$/u.test(body);
}

function attachedEnd(text, at, end, allowGroups = true) {
  while (at < end) {
    let next = at; while (/\s/.test(text[next] || '') && next < end) next++;
    const script = text[next] === '^' || text[next] === '_';
    if (script) {
      next++; while (/\s/.test(text[next] || '') && next < end) next++;
      if (text[next] !== '{' && text[next] !== '[') {
        if (text[next] === '\\') next += 1 + (/^[A-Za-z]+/.exec(text.slice(next + 1, end))?.[0].length || 0);
        else if (next < end) next += String.fromCodePoint(text.codePointAt(next)).length;
        at = next; continue;
      }
    }
    if (!script && !allowGroups) break;
    if (text[next] !== '{' && text[next] !== '[') break;
    const open = text[next], close = open === '{' ? '}' : ']';
    let level = 1; next++;
    while (next < end && level) {
      if (text[next] === '\\' && [open, close].includes(text[next + 1])) { next += 2; continue; }
      if (text[next] === open) level++;
      if (text[next] === close) level--;
      next++;
    }
    at = next;
    if (level) break;
  }
  return at;
}

function bareExtent(text, start, end, name) { return attachedEnd(text, start + name.length + 1, end); }
function delimiterEnd(text, at, end) {
  while (/\s/.test(text[at] || '') && at < end) at++;
  if (text[at] === '\\') return Math.min(end, at + 1 + (/^[A-Za-z]+/.exec(text.slice(at + 1, end))?.[0].length || 1));
  return Math.min(end, at + 1);
}
function leftGroupEnd(text, start, end) {
  let depth = 0, braces = 0;
  for (let at = start; at < end; at++) {
    if (text[at] === '\\' && /[{}]/.test(text[at + 1] || '')) { at++; continue; }
    if (text[at] === '{') braces++;
    if (text[at] === '}') braces--;
    if (braces !== 0 || text[at] !== '\\') continue;
    const match = /^\\(left|right)(?![A-Za-z])/.exec(text.slice(at, end));
    if (!match) continue;
    depth += match[1] === 'left' ? 1 : -1;
    if (depth === 0) return attachedEnd(text, delimiterEnd(text, at + match[0].length, end), end, false);
    at += match[0].length - 1;
  }
  return null;
}

function pathRanges(piece, offset) {
  const ranges = new Map();
  const looksLikePath = value => /^(?:\.\.?[\\/])/.test(value)
    || (value.includes('\\') && /\.[A-Za-z0-9]{1,16}[.,;!?)\]]*$/.test(value));
  for (const match of piece.matchAll(/[^\s<>"'，。！？；：]+/g)) {
    if (looksLikePath(match[0])) ranges.set(offset + match.index, offset + match.index + match[0].length);
  }
  // Quoted relative paths can contain spaces, while quoted ordinary formulas remain math.
  for (const match of piece.matchAll(/(["'])([^\r\n]*?)\1/g)) {
    if (looksLikePath(match[2]) && /^(?:[\p{L}\p{N}_.-]+\\|\\|\.\.?[\\/])/u.test(match[2])) {
      ranges.set(offset + match.index, offset + match.index + match[0].length);
    }
  }
  return ranges;
}

/** Conservative opt-in for an explicit request for mathematical source code. */
export function wantsMathSource(text) {
  if (typeof text !== 'string') return false;
  let prose = '', offset = 0;
  for (const block of fences(text)) { prose += text.slice(offset, block.start) + '\n'; offset = block.end; }
  prose += text.slice(offset);
  const clauses = prose.replace(/^\s*(?:\/code\s+|请使用代码工具处理[：:]\s*|请联网查证[：:]\s*)/u, '').split(/[，,。；;\n!?！？]/u);
  const sourceWords = /源码|源代码|源文件|source(?:\s+code)?|raw\s+(?:latex|tex)|代码/iu;
  if (clauses.some(clause => /(?:不要|不用|无需|不需要|不必|别|禁止|不想要|不希望|不是)\s*(?:(?:给我|给出|提供|输出|返回|展示|显示|生成|写出|保留|使用|看|发给我)\s*)?(?:(?:任何|原始|原生|纯|公式的)\s*)?(?:(?:latex|tex)\s*)?(?:源码|源代码|源文件|代码)|\b(?:do\s+not|don't)\s+(?:show|give|provide|return|output|write|include)\b[^,;\n]{0,24}\b(?:source|code)\b|\b(?:without|no)\s+(?:raw\s+)?(?:(?:latex|tex)\s+)?(?:source(?:\s+code)?|code)\b/iu.test(clause))) return false;
  return clauses.some(clause => /\b(?:latex|tex)\b/iu.test(clause) && sourceWords.test(clause)
    && (/^\s*(?:(?:请问|请|直接|只|麻烦|能否|可以|能不能|帮我)\s*){0,4}(?:给(?:我|出)?|提供|输出|返回|展示|显示|生成|写(?:出)?|保留|要)/u.test(clause)
      || /^\s*我(?:想要|想看|需要|要)/u.test(clause)
      || /^\s*(?:请\s*)?(?:用|使用|以)\s*(?:原始|纯)?\s*(?:latex|tex)[^，,。；;\n]{0,12}(?:源码|源代码|代码)(?:\s*$|[^，,。；;\n]{0,12}(?:表示|输出|回复|返回|展示|给出))/iu.test(clause)
      || /^\s*(?:please\s+)?(?:(?:can|could)\s+you\s+)?(?:show|give|provide|return|output|write)\b/iu.test(clause)
      || /^\s*(?:latex|tex)[^，,。；;\n]{0,16}(?:源码|源代码|代码)[^，,。；;\n]{0,8}(?:给我|发给我)/iu.test(clause)));
}

/**
 * Display-only subset conversion, never a TeX evaluator. start/end are UTF-16 offsets.
 * blocks preserve exact source/tex for the renderer. Unsupported text is a placeholder,
 * not a successful fallback. preserveSource explicitly opts out for source-code requests.
 */
export function formatMathText(text, { preserveSource = false } = {}) {
  const result = { text, needsRendering: false, issues: [], blocks: [] };
  if (typeof text !== 'string' || !text || preserveSource) return result;
  let out = '', cursor = 0;
  function add(start, end, tex, kind, display, forcedIssue = null, bare = false, keepSpacing = false) {
    let converted = null, parser, issue = forcedIssue;
    try {
      if (issue) throw new MathIssue(issue, 0);
      if (!bare && tex.length > MAX_FORMULA_LENGTH) throw new MathIssue('math_length_limit', 0);
      parser = new Parser(tex, display);
      const nodes = bare ? [parser.suffix(parser.atom(0), 0)] : parser.sequence();
      converted = keepSpacing ? join(nodes) : join(nodes).trim();
      if (!converted && !keepSpacing) throw new MathIssue('empty_math', 0);
      if (bare) {
        if (parser.i > MAX_FORMULA_LENGTH) throw new MathIssue('math_length_limit', parser.i);
        end = start + parser.i; tex = text.slice(start, end);
      }
    } catch (error) {
      if (!(error instanceof MathIssue)) throw error;
      converted = null;
      if (bare) {
        // A nested single-token command may consume a long prefix before reaching
        // a parser limit. Retain it once instead of reparsing overlapping prefixes.
        end = Math.max(end, start + Math.min(parser?.i || 0, tex.length));
        tex = text.slice(start, end);
      }
      issue = error.code;
      result.issues.push({ code: error.code, start, end, ...(error.command ? { command: error.command } : {}) });
    }
    const stats = parser?.stats;
    const reasons = issue ? [issue] : [
      ...(stats.operators ? ['operator_layout'] : []), ...(stats.lines || tex.trim().includes('\n') ? ['multiline_layout'] : []),
      ...(stats.nestedFraction ? ['nested_fraction'] : []), ...(display && (stats.fractions || stats.scripts > 2) ? ['display_layout'] : []),
      ...(stats.fractions && stats.roots ? ['mixed_fraction_root'] : []),
      ...(tex.length > 160 ? ['long_formula'] : []),
    ];
    const block = { start, end, source: text.slice(start, end), tex, kind, display, text: converted,
      needsRendering: reasons.length > 0, reasons };
    result.blocks.push(block); result.needsRendering ||= block.needsRendering;
    out += converted === null ? PLACEHOLDER : converted;
    return end;
  }
  function prose(start, end) {
    const piece = text.slice(start, end), runs = [...piece.matchAll(/`+/g)].map(m => ({ at: start + m.index, end: start + m.index + m[0].length, size: m[0].length }));
    const paths = pathRanges(piece, start);
    const next = new Map(), codeEnds = new Map();
    for (let r = runs.length - 1; r >= 0; r--) { if (next.has(runs[r].size)) codeEnds.set(runs[r].at, next.get(runs[r].size)); next.set(runs[r].size, runs[r].end); }
    let i = start;
    while (i < end) {
      if (codeEnds.has(i)) { const stop = codeEnds.get(i); out += text.slice(i, stop); i = stop; continue; }
      if (paths.has(i)) { const stop = paths.get(i); out += text.slice(i, stop); i = stop; continue; }
      const rest = text.slice(i, end);
      const opaque = /^(?:https?:\/\/[^\s<>"，。！？；：]+|[A-Za-z]:[\\/][^\r\n<>"，。！？；：]*|\\\\[A-Za-z0-9_.-]+\\[^\r\n<>"，。！？；：]*)/.exec(rest);
      if (opaque && (i === start || !/[A-Za-z0-9]/.test(text[i - 1]))) { out += opaque[0]; i += opaque[0].length; continue; }
      const marker = rest.startsWith('\\[') ? '\\[' : rest.startsWith('\\(') ? '\\(' : rest.startsWith('$$') ? '$$' : rest[0] === '$' ? '$' : null;
      const open = marker && !escaped(text, i) ? marker : null;
      if (open) {
        const close = open === '\\[' ? '\\]' : open === '\\(' ? '\\)' : open;
        const found = closing(text.slice(0, end), close, i + open.length);
        if (open === '$' && (found === -1 || !inlineDollar(text.slice(i + 1, found), text.slice(found + 1, found + 2)))) { out += text[i++]; continue; }
        if (found === -1) { i = add(i, end, text.slice(i + open.length, end), open === '\\(' ? 'inline' : 'display', open !== '\\(', 'unclosed_math'); continue; }
        i = add(i, found + close.length, text.slice(i + open.length, found), open === '$' || open === '\\(' ? 'inline' : 'display', open !== '$' && open !== '\\(');
        continue;
      }
      if ((rest.startsWith('\\)') || rest.startsWith('\\]')) && !escaped(text, i)) {
        i = add(i, i + 2, rest.slice(0, 2), 'bare', false, 'unmatched_math_delimiter'); continue;
      }
      if (rest[0] === '\\' && /[A-Za-z]/.test(rest[1] || '') && !escaped(text, i)) {
        const command = /^\\([A-Za-z]+)/.exec(rest)?.[1];
        if (command === 'left') {
          const stop = leftGroupEnd(text, i, end);
          const fallback = i + (rest.search(/[\r\n，。！？；]/) < 0 ? rest.length : rest.search(/[\r\n，。！？；]/));
          i = add(i, stop ?? fallback, text.slice(i, stop ?? fallback), 'bare', false, stop === null ? 'unclosed_delimiter' : null);
          continue;
        }
        if (command === 'right') {
          const stop = attachedEnd(text, delimiterEnd(text, i + 6, end), end, false);
          i = add(i, stop, text.slice(i, stop), 'bare', false, 'unmatched_right_delimiter'); continue;
        }
        if (STYLES.has(command)) {
          const boundary = rest.search(/[\r\n，。！？；]|\\[\[(]|\$/);
          const stop = boundary < 0 ? end : i + boundary;
          i = add(i, stop, text.slice(i, stop), 'bare', command === 'displaystyle'); continue;
        }
        const known = command && (Object.hasOwn(SYMBOLS, command) || Object.hasOwn(OPERATORS, command) || FUNCTIONS.has(command)
          || SPACING.has(command) || DELIMITER_SIZES.has(command) || RENDER_COMMANDS.has(command) || UNSAFE.has(command)
          || ['frac','dfrac','tfrac','sqrt','text','textrm','textnormal','mathrm','mathnormal','mathbb','begin','operatorname','limits','nolimits'].includes(command));
        if (known || (command && /^\s*[\{_^]/.test(rest.slice(command.length + 1)))) {
          // The parser consumes a bounded unambiguous command and its arguments/scripts.
          let limit = i + (rest.indexOf('\n') < 0 ? rest.length : rest.indexOf('\n'));
          if (command === 'begin') {
            const name = /^\\begin\{([A-Za-z*]+)\}/.exec(rest)?.[1];
            const endToken = name ? `\\end{${name}}` : null;
            const where = endToken ? rest.indexOf(endToken) : -1;
            if (where >= 0) limit = i + where + endToken.length;
          }
          const fallbackEnd = command === 'begin' ? limit : bareExtent(text, i, limit, command);
          i = add(i, fallbackEnd, text.slice(i, limit), 'bare', command === 'begin', null, true, SPACING.has(command)); continue;
        }
      }
      const point = String.fromCodePoint(text.codePointAt(i)); out += point; i += point.length;
    }
  }
  for (const block of fences(text)) {
    prose(cursor, block.start);
    if (block.math) add(block.start, block.end, text.slice(block.bodyStart, block.bodyEnd), 'fence', true, block.closed ? null : 'unclosed_math_fence');
    else out += text.slice(block.start, block.end);
    cursor = block.end;
  }
  prose(cursor, text.length);
  result.text = out;
  return result;
}
