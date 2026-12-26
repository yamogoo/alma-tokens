import type {ThemeBuilderConfig,ThemeDimensionConfig} from "./domain";
/** Legacy calibration is migration evidence, never an active Sidebar size API. */
export function migrateSidebar(config:ThemeBuilderConfig):void {
 const archive:Record<string,unknown>={};
 const dimensions=(value:ThemeDimensionConfig|undefined,key:string)=>{
  if(!value)return;
  const old=value.sidebar as unknown as Record<string,unknown>;
  if(old?.mode)return;
  const selected=old?.md??old?.medium??old?.default;
  if(!selected)return;
  archive[key]=old;
  value.sidebar={mode:{default:selected as ThemeDimensionConfig["sidebar"]["mode"]["default"]}};
 };
 dimensions(config.components?.dimensions,"dimensions");
 for(const [density,value]of Object.entries(config.axes?.density??{}))dimensions(value,`density.${density}`);
 for(const [density,layout]of Object.entries(config.relationships?.layout??{})){
  const old=layout.sidebar as unknown as Record<string,unknown>;
  if(old?.mode)continue;
  if(old?.md){archive[`relationships.${density}`]=old;layout.sidebar={mode:{default:old.md as typeof layout.sidebar.mode.default}}}
 }
 if(Object.keys(archive).length){
  config.compatibility??={};config.compatibility.sidebarGeometry??=archive;
  config.migrationIssues??=[];
  if(!config.migrationIssues.some(issue=>issue.id==="sidebar-mode-migration"))config.migrationIssues.push({id:"sidebar-mode-migration",severity:"warning",path:"sidebar/mode/default",message:"Sidebar size geometry retired. The md padding/radius and md layout relation remain the default calibration; all old branches are retained in compatibility.sidebarGeometry for product/layout review. Referenced geometry is classified by the layout migration."});
 }
 // Color variants did not exist in the built-in schema. Differing authored branches need review.
 const aliases=config.themes.aliases,groups=new Map<string,typeof aliases>();
 for(const alias of aliases){if(!/(^|\/)sidebar\//.test(alias.id))continue;const id=migrateSidebarPath(alias.id),group=groups.get(id)??[];group.push(alias);groups.set(id,group)}
 for(const [id,group]of groups){
  if(group.length<2)continue;
  const selected=group.find(alias=>/sidebar\/(?:md|medium)\//.test(alias.id))??group.find(alias=>/sidebar\/(?:mode\/default\/)?(?:background|border)$/.test(alias.id))??group[0];
  const differs=group.some(alias=>alias.light!==selected.light||alias.dark!==selected.dark);
  if(differs){config.compatibility??={};config.compatibility.sidebarAppearance??={};config.compatibility.sidebarAppearance[id]=group;config.migrationIssues??=[];const issueId=`sidebar-appearance-${id}`;if(!config.migrationIssues.some(issue=>issue.id===issueId))config.migrationIssues.push({id:issueId,severity:"error",path:id,message:"Legacy Sidebar branches contain different authored appearances. Values are preserved in compatibility.sidebarAppearance; classify these differences before exporting mode.default."})}
  config.themes.aliases=config.themes.aliases.filter(alias=>!group.includes(alias)||alias===selected);
 }
}
export function migrateSidebarPath(path:string):string {
 if(/^(component\/|theme\/default\/dimension\/)/.test(path))return path;
 return path.replace(/(^|\/)sidebar\/(?:size\/)?(?:sm|md|lg|small|medium|large|default)(?=\/)/g,"$1sidebar/mode/default").replace(/(^|\/)sidebar\/(background|border|paddingInline|radius)(?=\/|$)/g,"$1sidebar/mode/default/$2");
}
