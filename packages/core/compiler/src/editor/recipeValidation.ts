import type {ThemeBuilderConfig} from './domain'
import type {ComponentRecipeRecord} from './componentRecipes'
import {selectRecipeStyles,validateRecipeBindings,type StyleValue,type Selection} from './recipeStyles'
import type {ContrastPair} from './contrast'
import {propertyKind} from '@alma-tokens/tokens/recipe-token-kinds'

function reference(value?:StyleValue){
  return typeof value==='object'&&'token' in value?value.token:undefined
}

/** Inspect only changed recipes. A wildcard is checked against affected sparse
 * paint selectors, without creating a cartesian product of unrelated facets. */
export function validateRecipeRules(config:ThemeBuilderConfig,appearance:string,recipes:ComponentRecipeRecord[],tokens:Set<string>){
  const overrides=config.components.recipeOverrides
  const entries=overrides?.appearances[appearance]
  const pairs=new Map<string,ContrastPair>()
  if(!entries)return config.themes.contrast
  validateRecipeBindings(overrides)
  for(const [id,rules] of Object.entries(entries)){
    // Adapter identities are checked against trusted declarations at that boundary.
    if(id.includes('.'))continue
    const recipe=recipes.find(r=>r.id===id)
    if(!recipe)throw Error('Missing component recipe '+id)
    const styles=recipe.styles
    const axes:Record<string,object>={size:styles.size,...styles.variants,state:styles.states}
    const written=new Set<string>()
    const affected=new Map<string,Selection>()
    for(const {when,set} of rules){
      const selector=JSON.stringify(Object.entries(when).sort())
      for(const [axis,choice] of Object.entries(when)){
        if(!Object.hasOwn(axes[axis]??{},choice))throw Error('Unreachable selector '+id+'.'+axis+'.'+choice)
      }
      for(const [slot,properties] of Object.entries(set)){
        if(!recipe.slots.includes(slot))throw Error('Unknown override slot '+slot)
        for(const [property,value] of Object.entries(properties)){
          const key=[id,slot,property,selector].join('.')
          if(config.themes.revision&&written.has(key))throw Error('Conflicting rule '+key)
          written.add(key)
          const path=reference(value)
          if(config.themes.revision&&path?.endsWith('/borderSeparator')&&id!=='Separator')
            throw Error('Contextual Separator requires a Separator binding')
          if(config.themes.revision&&path&&/\/border(Low|Medium|High)$/.test(path)&&
             (!recipe.contract?.border||!['borderColor','strokeColor'].includes(property)))
            throw Error('Invalid border channel binding '+key)
          if(path&&!tokens.has(path))throw Error('Missing recipe dependency '+path+' in '+id)
          if(propertyKind(property)==='color')affected.set(selector,when)
        }
      }
    }
    if(!affected.size)continue
    const effective={...styles,compoundVariants:[...styles.compoundVariants,...rules]}
    const check=(selection:Selection)=>{
      const parts=selectRecipeStyles(effective,selection)
      for(const [name,part] of Object.entries(parts)){
        const background=reference(part.backgroundColor??part.background??parts.root?.backgroundColor??parts.root?.background)
        const foreground=reference(part.color)
        const border=reference(part.borderColor??part.strokeColor)
        if(background&&border&&/\/border(Low|Medium|High)$/.test(border)){
          const key=['recipe',id,name,border,background,selection.state].join('|')
          pairs.set(key,{id:key,foreground:border,background,kind:'nonText',inactive:selection.state==='disabled'})
        }
        if(!foreground||!background)continue
        const inactive=selection.state==='disabled'
        const key=['recipe',id,name,foreground,background,inactive?'disabled':'active'].join('|')
        pairs.set(key,{id:key,foreground,background,kind:'text',inactive})
      }
    }
    for(const when of affected.values()){
      check(when)
      for(const state of when.state?[]:styles.statePriority)check({...when,state})
      for(const condition of styles.compoundVariants){
        if(Object.entries(condition.when).every(([axis,value])=>!when[axis]||when[axis]===value))
          check({...when,...condition.when})
      }
    }
  }
  const contrast=config.themes.contrast
  return pairs.size?{pairs:[...contrast?.pairs??[],...pairs.values()],backdrops:contrast?.backdrops??{}}:contrast
}
