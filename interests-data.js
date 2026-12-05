// Phase 1: layout and sampling targets only. Positions use scene coordinates.
// Quotations remain unassigned until verified content and sources are supplied.
export const palette = Object.freeze({
  light: { background: '#F8F4ED', sage: '#73816F', clay: '#A65F52', blue: '#617D89',
    quotation: '#26231F', attribution: '#806B50', path: '#B29565', inactiveThread: '#73816F', activeThread: '#B29565', particles: '#B29565', shadow: '#26231F' },
  dark: { background: '#19293A', sage: '#94AA91', clay: '#D58A7B', blue: '#89A9BD',
    quotation: '#F4EFE6', attribution: '#C6AD8B', path: '#D7BF91', inactiveThread: '#94AA91', activeThread: '#D7BF91', particles: '#D7BF91', shadow: '#080F18' },
});

// Project the reference trail onto the desktop scene. Its control points describe
// the road only; the original icon styles and chronological order are unchanged.
const projectTrail = ([x, y]) => [16 + x * 0.73, 90 + y * 0.58];
const trailAnchors = [[251, 990], [615, 809], [280, 590], [743, 530],
  [1100, 425], [764, 214], [1173, 77]].map(projectTrail);
const trailCurves = [
  [[100, 955], [185, 985], [251, 990]],
  [[545, 1034], [744, 914], [615, 809]],
  [[487, 709], [141, 688], [280, 590]],
  [[394, 486], [551, 515], [743, 530]],
  [[964, 547], [1178, 601], [1100, 425]],
  [[1018, 259], [612, 314], [764, 214]],
  [[923, 96], [1060, 93], [1173, 77]],
  [[1306, 58], [1384, 31], [1422, 12]],
].map(segment => segment.map(projectTrail));

export const interests = Object.freeze([
  { id: 'music', name: 'Music', color: 'sage', size: 112, desktop: trailAnchors[0], mobile: [72, 1000] },
  { id: 'dance', name: 'Dance', color: 'clay', size: 104, desktop: trailAnchors[1], mobile: [260, 860] },
  { id: 'crafting', name: 'Crafting', color: 'sage', size: 104, desktop: trailAnchors[2], mobile: [104, 720] },
  { id: 'calligraphy', name: 'Calligraphy', color: 'clay', size: 91, desktop: trailAnchors[3], mobile: [270, 580] },
  { id: 'travel', name: 'Travel', color: 'blue', size: 105, desktop: trailAnchors[4], mobile: [104, 440] },
  { id: 'languages', name: 'Languages', color: 'sage', size: 100, desktop: trailAnchors[5], mobile: [270, 300] },
  { id: 'photography', name: 'Photography', color: 'blue', size: 105, desktop: trailAnchors[6], mobile: [104, 160] },
].map((interest, chronology) => Object.freeze({
  ...interest, chronology, asset: `assets/interests/${interest.id}.svg`,
  sampling: { viewBox: [0, 0, 100, 100], selector: 'path, circle', mode: ['calligraphy', 'languages'].includes(interest.id) ? 'fill' : 'stroke' },
  quotation: { text: null, author: null, source: { title: null, url: null, locator: null } },
  reveal: { desktop: [interest.desktop[0], interest.desktop[1] + 44], mobile: [200, interest.mobile[1] + 40] },
  hitArea: { width: 112, height: 112 }, initialState: 'static',
})));

// Directed creative relationships, independent of chronological ordering.
// Bends are fractions of each rendered source-to-target vector, not viewport coordinates.
export const affinities = Object.freeze([
  { source: 'music', target: 'dance', relationship: 'Musical rhythm becomes bodily movement.', geometry: { desktop: -0.22, mobile: -0.15 } },
  { source: 'calligraphy', target: 'crafting', relationship: 'A two-dimensional mark becomes a three-dimensional crafted form.', geometry: { desktop: 0.22, mobile: 0.18 } },
  { source: 'calligraphy', target: 'languages', relationship: 'Written strokes develop into different linguistic forms.', geometry: { desktop: -0.35, mobile: 0.28 } },
  { source: 'travel', target: 'languages', relationship: 'Travel encounters lead to linguistic and cultural discovery.', geometry: { desktop: 0.16, mobile: -0.20 } },
  { source: 'travel', target: 'photography', relationship: 'Travel experiences become captured visual memories.', geometry: { desktop: 0.35, mobile: -0.30 } },
].map(connection => Object.freeze({ ...connection, id: `${connection.source}-to-${connection.target}`,
  direction: 'source-to-target', geometry: Object.freeze({ type: 'cubic', ...connection.geometry }),
  hybridAnimation: `${connection.source}-to-${connection.target}` })));

export const animationStates = Object.freeze(['static', 'particles', 'text', 'affinity', 'hybrid']);
export const scenes = Object.freeze({
  desktop: { width: 1120, height: 710, start: projectTrail([57, 934]),
    end: projectTrail([1422, 12]), lift: 83, segments: trailCurves,
    earlier: projectTrail([48, 1016]), ribbon: [34, 14], shadow: [49, 23], shadowOffset: [1, 20] },
  mobile: { width: 400, height: 1100, start: [20, 1060], end: [363, 80], lift: 85,
    earlier: [18, 1095], ribbon: [18, 9], shadow: [27, 14], shadowOffset: [1, 12] },
});
