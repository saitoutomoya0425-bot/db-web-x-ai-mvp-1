import { createClient } from "@/lib/supabase/server";
import { toWorkDetails } from "@/lib/queries/public-works";
export type CatalogSort="popular"|"new"|"newest"|"release"|"recommended";
export class PublicCatalogUnavailableError extends Error {
  constructor() {
    super("Public catalog is temporarily unavailable");
    this.name = "PublicCatalogUnavailableError";
  }
}
export async function getCatalogWorks(options:{limit?:number;offset?:number;sort?:CatalogSort;genre?:string;maker?:string;series?:string}={}){
  const supabase=await createClient(),limit=Math.min(Math.max(options.limit??24,1),1000),offset=Math.max(options.offset??0,0);
  let query=supabase.from("videos").select("*").eq("is_published",true);
  if(options.genre)query=query.eq("genre",options.genre);
  if(options.maker)query=query.eq("maker_name",options.maker);
  if(options.series)query=query.eq("series_name",options.series);
  if(options.sort==="new"||options.sort==="newest")query=query.order("created_at",{ascending:false});
  else if(options.sort==="release")query=query.order("release_date",{ascending:false,nullsFirst:false});
  else if(options.sort==="recommended")query=query.order("favorite_count",{ascending:false}).order("popularity",{ascending:false}).order("created_at",{ascending:false});
  else query=query.order("popularity",{ascending:false}).order("created_at",{ascending:false});
  query=query.order("id",{ascending:true});
  const {data,error}=await query.range(offset,offset+limit-1);
  if(error)throw new PublicCatalogUnavailableError();
  return toWorkDetails(data);
}
export async function getMakerFacets(limit=100,offset=0){
  const supabase=await createClient(),{data,error}=await supabase.rpc("get_catalog_makers",{result_limit:limit,result_offset:offset});
  if(!error)return data??[];
  const {data:fallback}=await supabase.from("makers").select("name").order("name").range(offset,offset+limit-1);
  return (fallback??[]).map(item=>({name:item.name,work_count:0,popularity:0}));
}
export async function getGenreFacets(limit=100,offset=0){
  const supabase=await createClient(),{data,error}=await supabase.rpc("get_catalog_genres",{result_limit:limit,result_offset:offset});
  if(!error)return data??[];
  const {data:fallback}=await supabase.from("videos").select("genre,popularity").eq("is_published",true).not("genre","is",null).limit(1000);
  const counts=new Map<string,{name:string;work_count:number;popularity:number}>();
  for(const item of fallback??[]){if(!item.genre)continue;const current=counts.get(item.genre);counts.set(item.genre,{name:item.genre,work_count:(current?.work_count??0)+1,popularity:(current?.popularity??0)+Number(item.popularity??0)})}
  return [...counts.values()].sort((a,b)=>b.work_count-a.work_count).slice(offset,offset+limit);
}
