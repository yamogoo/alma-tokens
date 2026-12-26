/** Retired input paths only. This module never generates public token identities. */
export interface RetiredGeometry {owner:string;property:string;modelPath:string[];category:"composition"|"shape"|"product"|"obsolete"}

export function retiredGeometry(path:string):RetiredGeometry|undefined {
 const local=path.replace(/^component\/default\/composed\/layoutLegacy\//,"").replace(/^component\/default\/composed\/sidebarLayoutLegacy\//,"sidebar/").replace(/^(?:component\/default\/archetypes|theme\/default\/dimension)\//,"");
 if(local===path)return;
 const parts=local.split("/"),owner=parts[0],property=parts.at(-1)!;
 const retired=(owner==="card"&&path.startsWith("component/default/composed/layoutLegacy/"))||(owner==="view"&&["shell","primary","secondary"].includes(parts[1]))||owner==="sidebar"||(["panel","modal","popover"].includes(owner)&&["size","sm","md","lg"].includes(parts[1]))||(["message","tooltip","inlineLabel"].includes(owner)&&/^(padding.*|gap|radius)$/.test(property))||(["stack","inline","field"].includes(owner)&&property==="gap")||(owner==="item"&&["paddingInline","gap"].includes(property))||(owner==="scrollbar"&&property==="gutterPadding");
 if(!retired)return;
 const modelPath=parts.filter((part,index)=>!(part==="size"&&index===1));
 if(owner==="sidebar"&&["default","md","medium"].includes(modelPath[1]))modelPath.splice(1,1,"mode","default");
 return {owner,property,modelPath,category:/width|height|proportion/i.test(property)?"product":property==="radius"?"shape":/padding|gap/i.test(property)?"composition":"obsolete"};
}

export function hasRetiredNamespace(value:unknown):boolean {
 if(typeof value==="string")return /layoutLegacy|sidebarLayoutLegacy/.test(value);
 if(Array.isArray(value))return value.some(hasRetiredNamespace);
 return !!value&&typeof value==="object"&&Object.entries(value).some(([key,nested])=>hasRetiredNamespace(key)||hasRetiredNamespace(nested));
}
