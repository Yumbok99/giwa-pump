import {createPublicClient,createWalletClient,custom,http,defineChain,parseEther,formatEther,isAddress,type Address,type Hex} from 'viem';
import {AmmoraV4LaunchCurveClient,buildCreateAmmoraV4Launch,getAmmoraV4ConfigAtBlock,classifyAmmoraV4ExactInputFill,previewAmmoraLaunchFeeDistribution,previewAmmoraPoolCreationFeeDistribution,giwaSepoliaHardenedLaunchDeployment} from '@ammora-protocol/sdk';
import './style.css';

const CHAIN_ID=91342;
const chain=defineChain({id:CHAIN_ID,name:'GIWA Sepolia',nativeCurrency:{name:'Ether',symbol:'ETH',decimals:18},rpcUrls:{default:{http:['https://sepolia-rpc.giwa.io']}},blockExplorers:{default:{name:'GIWA Explorer',url:'https://sepolia-explorer.giwa.io'}},testnet:true});
const deployment=giwaSepoliaHardenedLaunchDeployment;
const core={configRegistry:deployment.contracts.configRegistry,launchFactory:deployment.contracts.launchFactory,graduationAdapter:deployment.contracts.graduationAdapter,feePolicy:deployment.contracts.feePolicy};
const pub=createPublicClient({chain,transport:http()});
let account:Address|null=null;
type Plan={label:string;to:Address;data:Hex;value:bigint;details:string};
let pending:Plan|null=null;

const app=document.querySelector('#app')!;
app.innerHTML=`
<header><h1>🚀 GIWA PUMP</h1><p>Token launchpad · GIWA Sepolia (91342) · Ammora SDK 0.4.4</p>
<button id="connect">Connect wallet</button> <span id="acct">Not connected</span></header>

<section class="warn"><h2>Owner fee preference: 1.5% — NOT applied</h2>
<p>Finding: SDK 0.4.4 / docs / pinned catalog expose <b>no owner-fee preset list and no 1.5% owner-fee parameter</b> for a launch.
Trading fee is fixed inside the <b>approved registered config</b> (<code>cliffFeeBps</code>, scheduler, <code>creatorShareOfNonProtocolBps</code>); protocol takes 20% of trading fee, pool-creation fee splits 10% protocol / 90% partner.
So this app never silently applies 1.5%. Instead: enter an approved <code>configId</code>, load it, and the app displays its actual supported fee terms for the operator to accept or reject before any signature. Choose a different approved config if its fee is not what you want.</p></section>

<section><h2>1 · Create token</h2>
<label>Approved configId (operator-entered, required) <input id="configId" placeholder="e.g. 0"></label>
<button id="loadConfig">Load config &amp; show supported fees</button><pre id="configOut">No config loaded.</pre>
<label>Name <input id="name" value="GIWA PUMP Token"></label>
<label>Symbol <input id="symbol" value="PUMP"></label>
<label>Metadata URI <input id="meta" placeholder="ipfs://… or https://…"></label>
<label>Creator metadata URI <input id="cmeta" placeholder="optional"></label>
<label>Token decimals <input id="dec" type="number" value="18"></label>
<button id="previewCreate">Preview create transaction</button></section>

<section><h2>2 · Bonding curve buy / sell</h2>
<label>Curve address <input id="curve" placeholder="0x…"></label>
<label>Amount in (ether units, 18dp) <input id="amt" value="0.001"></label>
<label>Slippage bps <input id="slip" type="number" value="100"></label>
<button id="quoteBuy">Quote + preview BUY (quote → token)</button>
<button id="quoteSell">Quote + preview SELL (token → quote)</button>
<pre id="tradeOut">No quote yet. Note: ERC-20 approval may be required before swap; plan shows approval requirement, approval is a separate explicit confirm.</pre></section>

<section><h2>3 · Graduation</h2>
<button id="grad">Check migration progress</button>
<button id="previewMigrate">Preview migrate transaction</button>
<pre id="gradOut">Uses curve address above.</pre></section>

<section class="plan"><h2>Transaction plan (preview only)</h2><pre id="planOut">Nothing prepared. Nothing is signed until you press Confirm &amp; sign.</pre>
<button id="confirm" disabled>Confirm &amp; sign in wallet</button>
<button id="cancel" disabled>Cancel preview</button><pre id="result"></pre></section>
<footer>Pinned deployment slot: ${deployment.slot} · Factory ${core.launchFactory} · Registry ${core.configRegistry} · FeePolicy ${core.feePolicy}</footer>`;

const $=(id:string)=>document.getElementById(id) as HTMLInputElement;
const out=(id:string,v:unknown)=>{document.getElementById(id)!.textContent=typeof v==='string'?v:JSON.stringify(v,(_,x)=>typeof x==='bigint'?x.toString():x,2)};
function setPlan(p:Plan){pending=p;out('planOut',`${p.label}\nTo: ${p.to}\nValue: ${formatEther(p.value)} ETH (${p.value} wei)\nData: ${p.data}\n\n${p.details}\n\n⚠️ Preview only — review fees above, then explicitly Confirm & sign.`);
 ($('confirm') as unknown as HTMLButtonElement).disabled=false;($('cancel') as unknown as HTMLButtonElement).disabled=false;}
function needAccount(){if(!account)throw new Error('Connect wallet first');return account}
function curveClient(){const c=$('curve').value.trim();if(!isAddress(c))throw new Error('Enter a valid curve address');return new AmmoraV4LaunchCurveClient(pub,c,core)}
let loadedConfig:any=null;

$('connect').onclick=async()=>{try{const eth=(window as any).ethereum;if(!eth)throw new Error('No injected wallet found');
 const wc=createWalletClient({chain,transport:custom(eth)});const [a]=await wc.requestAddresses();account=a;
 try{await wc.switchChain({id:CHAIN_ID})}catch{await wc.addChain({chain});await wc.switchChain({id:CHAIN_ID})}
 document.getElementById('acct')!.textContent=`Connected ${a} · chain 91342`;}catch(e){out('result',String(e))}};

$('loadConfig').onclick=async()=>{try{const id=BigInt($('configId').value.trim());const block=await pub.getBlockNumber();
 loadedConfig=await getAmmoraV4ConfigAtBlock(pub,core.configRegistry,id,block);const c=loadedConfig.config;
 out('configOut',{configId:id.toString(),enabled:loadedConfig.enabled,asOfBlock:block.toString(),configHash:loadedConfig.configHash,
  supportedFees:{cliffFeeBps:c.cliffFeeBps,cliffFeePercent:c.cliffFeeBps/100,creatorShareOfNonProtocolBps:c.creatorShareOfNonProtocolBps,
   feeSchedulerMode:c.feeSchedulerMode,poolCreationFeeWei:c.poolCreationFee.toString(),poolCreationFeeEth:formatEther(c.poolCreationFee),
   poolCreationSplit:previewAmmoraPoolCreationFeeDistribution(c.poolCreationFee),
   migrationQuoteFeeBps:c.migrationQuoteFeeBps,postMigrationFeeBps:c.postMigrationFeeBps},
  note:'These are the ONLY supported fees for this config. Preferred 1.5% owner fee is not a preset and is not applied. Operator: accept these terms or enter a different approved configId.',
  quoteToken:c.quoteToken,totalSupply:c.totalSupply.toString()});}catch(e){out('configOut',String(e))}};

$('previewCreate').onclick=()=>{try{needAccount();if(!loadedConfig)throw new Error('Load an approved config first so supported fees are shown');
 const id=BigInt($('configId').value.trim());if(id!==loadedConfig.configId)throw new Error('configId changed — reload config');
 const fee=loadedConfig.config.poolCreationFee as bigint;
 const tx=buildCreateAmmoraV4Launch({name:$('name').value,symbol:$('symbol').value,metadataURI:$('meta').value,creatorMetadataURI:$('cmeta').value,tokenDecimals:Number($('dec').value)},id,fee);
 setPlan({label:'Create token via buildCreateAmmoraV4Launch',to:core.launchFactory,data:tx.data,value:tx.value,
  details:`Config ${id} · poolCreationFee ${formatEther(fee)} ETH · cliff fee ${loadedConfig.config.cliffFeeBps} bps (${loadedConfig.config.cliffFeeBps/100}%) · creator share of non-protocol ${loadedConfig.config.creatorShareOfNonProtocolBps} bps. 1.5% preference NOT applied.`});
 }catch(e){out('result',String(e))}};

async function trade(baseForQuote:boolean){try{const acct=needAccount();const client=curveClient();
 const amount=parseEther($('amt').value.trim()||'0');if(amount<=0n)throw new Error('Amount must be > 0');
 const quote=await client.quoteExactInput(amount,baseForQuote);
 const fill=classifyAmmoraV4ExactInputFill(quote,baseForQuote);
 const plan=await client.planSwapExactInput({includedAmountIn:amount,baseForQuote,allowPartialFill:fill.allowPartialFill,
  slippageBps:Number($('slip').value),recipient:acct,deadline:BigInt(Math.floor(Date.now()/1000)+600)});
 const state=await client.getState();
 const dist=loadedConfig?previewAmmoraLaunchFeeDistribution(plan.quote.fee,loadedConfig.config.creatorShareOfNonProtocolBps,false):null;
 out('tradeOut',{direction:baseForQuote?'SELL token→quote':'BUY quote→token',amountIn:plan.quote.amountIn.toString(),
  expectedOut:plan.quote.amountOut.toString(),minimumOut:plan.quote.minimumAmountOut.toString(),amountLeft:plan.quote.amountLeft.toString(),
  fee:plan.quote.fee.toString(),feeDistributionIfConfigLoaded:dist,currentFeeBps:state.currentFeeBps,fill,
  approvalRequirement:plan.approvalRequirement,asOfBlock:plan.quote.asOfBlock.toString()});
 const t=plan.transaction as any;
 setPlan({label:baseForQuote?'Sell on bonding curve':'Buy on bonding curve',to:t.to,data:t.data,value:t.value??0n,
  details:`Expected out ${plan.quote.amountOut} · min out ${plan.quote.minimumAmountOut} · fee ${plan.quote.fee} (included in amountIn) · currentFeeBps ${state.currentFeeBps}. If approvalRequirement shows a token approval is needed, approve that exact amount first in a separate confirmed step.`});
 }catch(e){out('tradeOut',String(e))}}
$('quoteBuy').onclick=()=>trade(false);
$('quoteSell').onclick=()=>trade(true);

$('grad').onclick=async()=>{try{const client=curveClient();const block=await pub.getBlockNumber();
 const p=await client.getMigrationProgressAtBlock(block);const s=await client.getState();
 out('gradOut',{...p,progressPercent:p.progressBps/100,status:s.status,quoteReserve:s.quoteReserve.toString(),baseReserve:s.baseReserve.toString()});
 }catch(e){out('gradOut',String(e))}};
$('previewMigrate').onclick=async()=>{try{needAccount();const client=curveClient();const p=await client.planMigrate();const t=p.transaction as any;
 setPlan({label:'Graduate / migrate curve',to:t.to,data:t.data,value:t.value??0n,details:`asOfBlock ${p.asOfBlock}. Migration protocol fee is 20 bps of migrated liquidity per SDK policy. Only sign if progress shows ready.`});
 }catch(e){out('gradOut',String(e))}};

$('cancel').onclick=()=>{pending=null;out('planOut','Preview cancelled. Nothing signed.');($('confirm') as unknown as HTMLButtonElement).disabled=true};
$('confirm').onclick=async()=>{try{if(!pending)throw new Error('No preview');const acct=needAccount();
 const wc=createWalletClient({chain,transport:custom((window as any).ethereum)});
 const hash=await wc.sendTransaction({account:acct,to:pending.to,data:pending.data,value:pending.value});
 out('result',`Submitted: ${hash}\nhttps://sepolia-explorer.giwa.io/tx/${hash}`);pending=null;($('confirm') as unknown as HTMLButtonElement).disabled=true;
 }catch(e){out('result',String(e))}};
