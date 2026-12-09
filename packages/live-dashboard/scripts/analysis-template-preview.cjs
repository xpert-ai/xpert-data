// Test/build-only adapter. Production HTML never contains this SDK or synthetic rows.
const {html}=require('./analysis-template-html.cjs')
function preview(spec,{rows=spec.rows.map(row=>Object.fromEntries(spec.fields.map(([key],i)=>[key,row[i]]))),title=spec.title}={}){
 const context={title,inputs:{data:{bindingId:'preview',datasetId:'data',fields:Object.fromEntries(spec.fields.map(([key])=>[key,key])),synthetic:true}},parameters:{}}
 const dataset={rows,completeness:{scope:'full_query_result',truncated:false,returnedRows:rows.length,totalRows:rows.length}}
 const safe=x=>JSON.stringify(x).replace(/</g,'\\u003c')
 return html(spec).replace('<head>',`<head><script type="application/json" id="xpert-template-context">${safe(context)}</script><script>window.previewDataset=${safe(dataset)};window.previewListeners=[];window.xpertLiveArtifact={subscribe:(id,fn)=>{previewListeners.push(fn);return()=>{}},ready:async()=>({theme:'light'}),query:async()=>{previewListeners.forEach(fn=>fn(window.previewDataset));return window.previewDataset},refresh:async()=>window.xpertLiveArtifact.query()};</script>`)
}
module.exports={preview}
