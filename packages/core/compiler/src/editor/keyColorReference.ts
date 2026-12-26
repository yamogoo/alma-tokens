export const metaColorRoot = 'theme/default/meta/color/';
export const metaColorPath = (name: string) => metaColorRoot + name;
export const isMetaColor = (path: string) => path.startsWith(metaColorRoot) && !path.slice(metaColorRoot.length).includes('/');
// Both channels follow one key, including on reset, replacement and mode changes.
export const metaChannel = (keyPath:string, channel:'color'|'opacity') =>
  'meta/'+keyPath.slice(metaColorRoot.length)+'/'+channel;
export const validMetaName = (name: string) => typeof name === 'string' && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name);


// Label edits leave the slug intact. Structural renames go through renameKeyColor.
export function keyColorReference(value:string) {
  const name=value.startsWith('theme.color.')?value.slice('theme.color.'.length):'';
  return validMetaName(name)?metaColorPath(name):value;
}

export function roleStep(reference:string) {
  const match=/^([a-z0-9_-]+(?:\/[a-z0-9_-]+)*)\/(\d+)$/i.exec(reference);
  if(!match || isMetaColor(reference)) throw Error('Expected a palette role and step · '+reference);
  return {kind:'roleStep' as const, roleId:match[1], stepId:match[2]};
}
