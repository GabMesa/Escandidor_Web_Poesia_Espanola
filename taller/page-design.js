const controls=[
  ['paper','Papel',[['A4','A4 · 210 × 297 mm'],['A5','A5 · 148 × 210 mm'],['Carta','Carta · 216 × 279 mm']]],
  ['columns','Columnas',[[1,'Una columna'],[2,'Dos columnas'],[3,'Tres columnas']]],
  ['align','Alineación',[['left','Izquierda'],['center','Centrado'],['right','Derecha']]],
  ['spacing','Interlineado',[[1.2,'Compacto'],[1.4,'Normal'],[1.7,'Amplio']]]
];
export function layoutControls(layout){
  return controls.map(([key,label,options])=>`<label>${label}<select data-layout="${key}">${options.map(([id,name])=>
    `<option value="${id}" ${id===layout[key]?'selected':''}>${name}</option>`).join('')}</select></label>`).join('');
}
export function applyLayout(flow,layout){
  Object.assign(flow.style,{columnCount:layout.columns,columnGap:layout.columns>1?'18px':'0px',
    textAlign:layout.align,lineHeight:layout.spacing});
}
// CSS adds one gutter between adjacent pages as well as between columns.
export function pageCount(flow){
  const gap=parseFloat(flow.style.columnGap)||0;
  flow.style.columnFill='auto';
  return Math.max(1,Math.ceil((flow.scrollWidth+gap-1)/(flow.clientWidth+gap)));
}
