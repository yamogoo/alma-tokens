import { ALMA_EXTENDED_ROOT, almaCodeRoleSchema, normalizeExtendedRolePath, ALMA_INTERACTION_STATES, extendedRoleTokenPath, type ExtendedSemanticRole, type ThemeBuilderConfig } from './domain';
import { colorChannels } from './surfaceModel';
export { colorChannels };
export const appearanceChannels = [...colorChannels, 'effect'] as const;
export type AppearanceChannel = typeof appearanceChannels[number];

export const channelDefaults = {
  background: { light: 'neutral/100', dark: 'neutral/900' },
  foreground: { light: 'neutral/950', dark: 'neutral/50' },
  border: { light: 'neutral/200', dark: 'neutral/800' },
};

export function hasColorPair(role: ExtendedSemanticRole) {
  return role.channels.includes('background') && role.channels.includes('foreground');
}

export function channelLabel(channel: string) {
  return channel.charAt(0).toUpperCase() + channel.slice(1);
}

// Overrides are stored by path. Move only this role's exact leaves, never a nested role's prefix.
export function transferRoleOverrides(config: ThemeBuilderConfig, role: ExtendedSemanticRole, target?: ExtendedSemanticRole, copy=false) {
  function transfer<T extends object>(records: Record<string,T> | undefined, from:string, to?:string) {
    if(!records?.[from] || from===to)return;
    if(to)records[to]={...records[from]};
    if(!copy)delete records[from];
  }
  for(const state of ALMA_INTERACTION_STATES){
    const from=extendedRoleTokenPath({...role,interactive:true},'effect',state);
    const to=target&&extendedRoleTokenPath({...target,interactive:true},'effect',state);
    for(const t of config.settings?.interaction?.targets??[])transfer(t.overrides.cells,from,to);
  }
  for(const channel of colorChannels) {
    if(!role.channels.includes(channel))continue;
    for(const state of ALMA_INTERACTION_STATES) {
      const from=extendedRoleTokenPath({...role,interactive:true},channel,state);
      const to=target&&extendedRoleTokenPath({...target,interactive:true},channel,state);
      for(const t of config.settings?.interaction?.targets??[]){
        transfer(t.overrides.cells,from,to);
        transfer(t.overrides.opacity,from,to);
      }
      transfer(config.themes.stateOverrides,from,to);
      transfer(config.themes.transparency.overrides,from,to);
    }
  }
}

function pathsFor(role:ExtendedSemanticRole){
 return role.channels.flatMap(channel=>role.interactive?ALMA_INTERACTION_STATES.map(state=>extendedRoleTokenPath(role,channel,state)):[extendedRoleTokenPath(role,channel)]);
}
export function roleProblem(roles:ExtendedSemanticRole[],candidate:ExtendedSemanticRole){
 const normalized=normalizeExtendedRolePath(candidate.path),parts=normalized.split('/');
 if(!normalized||parts.some(part=>!/[a-z0-9]/.test(part)||['__proto__','constructor','prototype'].includes(part)))return 'Enter a valid token path.';
 if(!candidate.interactive&&parts[0]==='surface')return 'The surface namespace is used by interactive roles.';
 if(candidate.interactive&&parts[0]==='card')return 'Card appearance is defined in Alma default.';
 const used=[...almaCodeRoleSchema.map(role=>`${ALMA_EXTENDED_ROOT}/${role.id}`),...roles.filter(role=>role.id!==candidate.id).flatMap(pathsFor)];
 if(pathsFor(candidate).some(id=>used.some(other=>id===other||id.startsWith(other+'/')||other.startsWith(id+'/'))))return 'This token path is already used by another role.';
 return '';
}
