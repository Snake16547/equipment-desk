let mode="checkout", inventory=[], selected=[], returnLoans=[], savedPeople=[], quantityValues={};
const $=id=>document.getElementById(id);
async function api(url,opts={}){let r=await fetch(url,{...opts,headers:{"Content-Type":"application/json",...(opts.headers||{})}});let d=await r.json().catch(()=>({detail:"Unexpected server response"}));if(!r.ok)throw Error(d.detail||"Something went wrong.");return d}
async function loadInventory(){try{inventory=await api("/api/public/inventory");$("availability").innerHTML=inventory.map(e=>`<div class="avail-row"><span>${esc(e.name)}</span><span class="pill ${e.available===0?'warn':''}">${e.available} available</span></div>`).join("")||'<p class="muted">No equipment has been added yet.</p>'}catch(e){$("availability").textContent="Could not load inventory."}}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function show(id){["home","flow","confirm","done"].forEach(x=>$(x).classList.toggle("hidden",x!==id))}
function goHome(){selected=[];returnLoans=[];["first","last","phone","project"].forEach(x=>$(x).value="");$("flowError").textContent="";$("confirmError").textContent="";show("home");loadInventory()}
function start(which){mode=which;selected=[];quantityValues={};loadPeople();$("flowTitle").textContent=which==="checkout"?"Who is taking equipment?":"Who is returning equipment?";$("projectWrap").classList.toggle("hidden",which!=="checkout");$("selection").innerHTML=which==="checkout"?checkoutChoices():"<p class='muted'>Enter your name and phone number, then continue to find your outstanding equipment.</p>";$("continue").textContent=which==="checkout"?"Continue":"Find my equipment";$("flowError").textContent="";show("flow")}
function checkoutChoices(){
 const available=inventory.filter(e=>e.available>0);
 const categories=[...new Set(available.map(e=>e.category||"Uncategorized"))].sort((a,b)=>a.localeCompare(b));
 if(!available.length)return '<p class="muted">No equipment is currently available.</p>';
 return categories.map(category=>{
   const items=available.filter(e=>(e.category||"Uncategorized")===category);
   return `<section class="checkout-category"><h3>${esc(category)}</h3><div class="equip-list">${items.map(e=>{
     const selectedItem=selected.find(x=>x.id===e.id);
     const quantity=quantityValues[e.id]??selectedItem?.quantity??1;
     return `<div class="equip-choice"><label class="checkline"><input type="checkbox" data-id="${e.id}" ${selectedItem?"checked":""} onchange="toggleItem('${e.id}',this.checked)"><span><strong>${esc(e.name)}</strong><small>${e.available} available</small></span></label>${e.tracking==="quantity"?`<input class="qty" type="number" inputmode="numeric" min="1" max="${e.available}" value="${quantity}" aria-label="Quantity for ${esc(e.name)}" data-qty="${e.id}" oninput="saveQty('${e.id}',this.value)" onchange="saveQty('${e.id}',this.value)">`:"<span class='pill'>1 item</span>"}</div>`;
   }).join("")}</div></section>`;
 }).join("")+`<p class="muted">${selected.length} equipment entries selected.</p>`;
}
function saveQty(id,qty){
 const value=Number(qty);
 quantityValues[id]=value;
 const item=selected.find(x=>x.id===id);
 if(item)item.quantity=value;
}
async function loadPeople(){try{savedPeople=await api('/api/public/people');$('savedPeopleWrap').classList.toggle('hidden',!savedPeople.length);$('savedPerson').innerHTML='<option value="">Enter details manually</option>'+savedPeople.map(p=>`<option value="${esc(p.id)}">${esc(p.first_name)} ${esc(p.last_name)}</option>`).join('')}catch(e){$('savedPeopleWrap').classList.add('hidden')}}
async function chooseSavedPerson(id){if(!id){['first','last','phone','project'].forEach(k=>$(k).value='');return}try{let p=await api('/api/public/people/'+encodeURIComponent(id)+'/details',{method:'POST'});$('first').value=p.first_name;$('last').value=p.last_name;$('phone').value=p.phone;$('project').value=p.project||''}catch(e){$('flowError').textContent=e.message}}

function toggleItem(id,on){
 if(on){
   const existing=selected.find(x=>x.id===id);
   const quantity=quantityValues[id]??existing?.quantity??1;
   selected=[...selected.filter(x=>x.id!==id),{id,quantity}];
 }else{
   selected=selected.filter(x=>x.id!==id);
 }
 const count=document.querySelector("#selection .muted");
 if(count)count.textContent=`${selected.length} equipment entries selected.`;
}
function person(){let first=$("first").value.trim(),last=$("last").value.trim(),phone=$("phone").value.trim();if(!first||!last||phone.replace(/\D/g,"").length<5)throw Error("Please enter your first name, last name and a valid phone number.");return {first_name:first,last_name:last,phone,project:$("project").value.trim()}}
async function continueFlow(){try{let p=person();$("flowError").textContent="";if(mode==="checkout"){let items=selected.map(x=>{let e=inventory.find(y=>y.id===x.id),q=e.tracking==="quantity"?Number(quantityValues[x.id]??x.quantity??1):1;if(!Number.isInteger(q)||q<1||q>e.available)throw Error(`Choose a valid quantity for ${e.name}.`);return {equipment_id:x.id,quantity:q}});if(!items.length)throw Error("Please select at least one item.");selected=items;renderSummary(p,items.map(x=>({name:inventory.find(e=>e.id===x.equipment_id).name,quantity:x.quantity})));show("confirm")}else{let loans=await api("/api/public/returns/search",{method:"POST",body:JSON.stringify(p)});if(!loans.length)throw Error("No outstanding equipment found for those details. Check your name and phone number.");returnLoans=loans;renderReturnChoices(loans);$("flowTitle").textContent="Select what you're returning";$("continue").textContent="Continue";$("continue").onclick=confirmReturns;}}catch(e){$("flowError").textContent=e.message}}
function renderSummary(p,items){$("summary").innerHTML=`<p><strong>${esc(p.first_name)} ${esc(p.last_name)}</strong><br>${esc(p.phone)}</p><ul>${items.map(x=>`<li>${esc(x.name)} × ${x.quantity}</li>`).join("")}</ul>`}
function renderReturnChoices(loans){$("selection").innerHTML=`<h3>Your outstanding equipment</h3><div class="equip-list">${loans.map(l=>`<label class="equip-choice checkline"><input type="checkbox" checked data-loan="${l.loan_id}"><span><strong>${esc(l.equipment_name)}</strong><small>${l.remaining} outstanding</small></span></label>`).join("")}</div>`}
function confirmReturns(){let ids=[...document.querySelectorAll("[data-loan]:checked")].map(x=>x.dataset.loan);if(!ids.length){$("flowError").textContent="Select at least one item to return.";return}returnLoans=ids;$("summary").innerHTML=`<p><strong>${esc($("first").value)} ${esc($("last").value)}</strong><br>${esc($("phone").value)}</p><ul>${ids.map(id=>{let l=window.returnLoansData?.find(x=>x.loan_id===id)||[];return `<li>${esc(l.equipment_name||"Selected equipment")} × ${l.remaining||1}</li>`}).join("")}</ul>`;show("confirm")}
async function submitFlow(){try{let p=person(),result;if(mode==="checkout")result=await api("/api/public/checkout",{method:"POST",body:JSON.stringify({...p,items:selected})});else result=await api("/api/public/returns",{method:"POST",body:JSON.stringify({...p,loan_ids:returnLoans})});$("doneMessage").textContent=result.message;show("done")}catch(e){$("confirmError").textContent=e.message}}
function backToFlow(){show("flow")}
const originalContinue=continueFlow;
$("continue").onclick=originalContinue;
const oldRenderReturnChoices=renderReturnChoices;
renderReturnChoices=function(loans){window.returnLoansData=loans;oldRenderReturnChoices(loans);$("continue").onclick=confirmReturns};
loadInventory();
async function loadVersion(){try{const r=await api("/api/version");$("appVersion").textContent=r.version||"unknown"}catch(e){$("appVersion").textContent="Version unavailable"}}
loadVersion();
