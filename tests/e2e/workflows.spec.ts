import { test, expect, type Page } from '@playwright/test';

const password='MitraDemo!2026';
async function signIn(page:Page,email:string){
  await page.goto('/login');
  await page.getByLabel('Work email').fill(email);
  await page.getByLabel('Password').fill(password);
  await Promise.all([
    page.waitForURL(/\/(government|contractor|engineer)\/dashboard$/),
    page.getByRole('button',{name:'Sign in'}).click()
  ]);
}
test('invalid login is rejected and shows an error',async({page})=>{
  await page.goto('/login');await page.getByLabel('Work email').fill('missing@projectmitra.local');await page.getByLabel('Password').fill('incorrect');
  await page.getByRole('button',{name:'Sign in'}).click();await expect(page.getByRole('alert')).toContainText('incorrect');
});
test('public QR board is available without login and print-ready',async({page})=>{
  await page.goto('/citizen');
  const board=await page.evaluate(async()=>{
    const projects=await fetch('/api/v1/public/projects?limit=1').then(response=>response.json());
    const project=projects.data.items[0];
    const response=await fetch('/api/v1/public/projects/'+project._id+'/qr-board');
    const body=await response.json();
    return {projectId:project._id,projectName:project.name,status:response.status,data:body.data,bodyText:JSON.stringify(body.data)};
  });
  expect(board.status).toBe(200);
  expect(board.data.projectName).toBe(board.projectName);
  expect(board.data.sanctionedBudget).toBeGreaterThan(0);
  expect(board.bodyText).not.toMatch(/workerName|internalComment|fieldEngineer/i);
  await page.goto('/qr-board/'+board.projectId);
  await expect(page.getByRole('heading',{name:board.projectName})).toBeVisible();
  await expect(page.getByRole('img',{name:'Scan to open the public project board'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Print / Save PDF'})).toBeVisible();
  await page.emulateMedia({media:'print'});
  await expect(page.locator('.qr-board-print')).toBeVisible();
  await expect(page.getByRole('button',{name:'Print / Save PDF'})).toBeHidden();
});
test('government officer creates a project and can inspect it',async({page})=>{
  await signIn(page,'officer@projectmitra.local');await page.goto('/government/projects');
  await page.getByRole('button',{name:'Create project'}).click();
  const name='E2E Demo Project '+Date.now();
  await page.getByLabel('Project name').fill(name);await page.getByLabel('Sanctioned budget (₹)').fill('2000000');
  await page.getByLabel('Start date').fill('2026-01-01');await page.getByLabel('Expected completion').fill('2027-12-31');
  const contractorId=await page.evaluate(async()=>{const response=await fetch('/api/v1/users');const directory=await response.json();return directory.data.contractors[0]._id});
  await page.getByLabel('Assigned contractor').selectOption(contractorId);
  await page.getByRole('button',{name:'Create project'}).last().click();
  await expect(page.getByRole('heading',{name,exact:true})).toBeVisible();
});
test('contractor submits progress with live camera evidence and GPS',async({page,context})=>{
  await context.grantPermissions(['camera','geolocation']);await context.setGeolocation({latitude:28.6139,longitude:77.2090,accuracy:12});
  await signIn(page,'contractor@projectmitra.local');await page.goto('/contractor/dashboard');
  await page.getByLabel('Work description').fill('E2E verified progress report');await page.getByLabel('Physical progress (%)').fill('67.5');
  await page.getByLabel('Work completed').fill('Pier inspection and concrete placement');
  await page.getByRole('button',{name:'Open live camera'}).click();await page.getByRole('button',{name:'Capture frame + GPS'}).click();
  await expect(page.getByText('REVIEW BEFORE UPLOAD')).toBeVisible();await page.getByRole('button',{name:'Confirm and upload'}).click();
  await expect(page.getByText(/saved as unverified/)).toBeVisible({timeout:15000});
  await page.getByRole('button',{name:'Submit progress'}).click();
  await expect(page.getByText(/retained as a new historical record/)).toBeVisible();
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
});
test('engineer captures GPS and synchronizes a field report',async({page,context})=>{
  await context.grantPermissions(['geolocation']);await context.setGeolocation({latitude:28.6139,longitude:77.2090});
  await signIn(page,'engineer@projectmitra.local');await page.goto('/engineer/dashboard');
  await page.getByRole('button',{name:'Capture device GPS'}).click();await expect(page.getByText(/from project|GPS captured/)).toBeVisible();
  await page.getByLabel('Engineering observation').fill('E2E engineer site observation');
  await page.getByLabel('Observed progress (%)').fill('70');await page.getByLabel('Work completed').fill('Inspected the current structure');
  await page.getByRole('button',{name:'Save field report'}).click();
  await expect(page.getByText(/saved locally and queued|saved on this device/)).toBeVisible();
  await expect(page.getByText('No pending reports. Saved field submissions are retained until the server acknowledges them.')).toBeVisible({timeout:10000});
});
test('government report generation handles provider failure and supports review when available',async({page})=>{
  test.setTimeout(90000);
  await signIn(page,'admin@projectmitra.local');await page.goto('/government/reports');
  await expect(page.getByRole('heading',{name:'Government report workflow'})).toBeVisible();
  await page.getByLabel('Project').selectOption({label:'PM-2026-NH44 · NH-44 Elevated Viaduct'});
  await page.getByLabel('Period from').fill('2026-12-01');await page.getByLabel('Period to').fill('2026-12-24');
  await page.getByRole('button',{name:'Generate AI report'}).click();
  const ready=page.getByText('AI GENERATED',{exact:true});const providerError=page.getByRole('alert');
  await expect.poll(async()=>Boolean(await ready.count())||Boolean(await providerError.count()),{timeout:30000}).toBe(true);
  if(await providerError.count()){await expect(providerError).toContainText(/provider|configured|report/i);return;}
  const report=page.getByRole('article').filter({hasText:'NH-44 Elevated Viaduct'}).first();
  await expect(report.getByText('AI GENERATED',{exact:true})).toBeVisible();
  await report.getByRole('button',{name:'Request review'}).click();
  await expect(report.getByText('PENDING REVIEW',{exact:true})).toBeVisible();
  await report.getByRole('button',{name:'Approve report'}).click();
  await expect(report.getByText('APPROVED',{exact:true})).toBeVisible();
});
test('field reports remain queued after a failed sync and can be retried',async({page,context})=>{
  await context.grantPermissions(['geolocation']);await context.setGeolocation({latitude:28.6139,longitude:77.2090});
  await signIn(page,'engineer@projectmitra.local');await page.goto('/engineer/dashboard');
  await expect(page.getByRole('button',{name:/NH-44 Elevated Viaduct/})).toBeVisible();
  await page.getByRole('button',{name:'Capture device GPS'}).click();await expect(page.getByText(/from project/)).toBeVisible();
  await page.route('**/api/v1/engineer/sync',route=>route.abort());
  await page.getByLabel('Engineering observation').fill('E2E interrupted field sync');
  await page.getByLabel('Observed progress (%)').fill('71');await page.getByLabel('Work completed').fill('Recorded while sync is interrupted');
  await page.getByRole('button',{name:'Save field report'}).click();
  await expect(page.getByRole('button',{name:'Retry sync'})).toBeEnabled();
  await expect(page.getByText('Needs attention',{exact:true})).toBeVisible();
  await page.unroute('**/api/v1/engineer/sync');await page.getByRole('button',{name:'Retry upload'}).click();
  await expect(page.getByText('No pending reports. Saved field submissions are retained until the server acknowledges them.')).toBeVisible({timeout:10000});
  await expect.poll(()=>page.evaluate(async()=>{const r=await fetch('/api/v1/inspections');const p=await r.json();return p.data.some((x:{observations:string})=>x.observations==='E2E interrupted field sync')})).toBe(true);
});
test('engineers can reopen cached assignments when offline',async({page,context})=>{
  await signIn(page,'engineer@projectmitra.local');await page.goto('/engineer/dashboard');
  await expect(page.getByRole('button',{name:/NH-44 Elevated Viaduct/})).toBeVisible();
  await page.evaluate(()=>navigator.serviceWorker.ready);
  await context.setOffline(true);await page.reload();
  await expect(page.getByText('Field Verification & Geo-Telemetry')).toBeVisible();
  await expect(page.getByRole('button',{name:/NH-44 Elevated Viaduct/})).toBeVisible();
});
test('citizens see public projects without sign-in and not officer records',async({page})=>{
  await page.goto('/citizen');await expect(page.getByText('Projects in the public ledger')).toBeVisible();
  await expect(page.getByText('NH-44 Elevated Viaduct')).toBeVisible();
  const publicResponse=await page.evaluate(async()=>fetch('/api/v1/public/projects').then(r=>r.json()));
  expect(publicResponse.data.items[0]).not.toHaveProperty('contractorId');expect(publicResponse.data.items[0]).not.toHaveProperty('engineerIds');
  await page.getByRole('link',{name:/View public project details/}).first().click();await expect(page).toHaveURL(/citizen\/projects/);
});
test('contractor cannot open the government dashboard',async({page})=>{
  await signIn(page,'contractor@projectmitra.local');await page.goto('/government/dashboard');
  await expect(page).toHaveURL(/contractor\/dashboard/);
});
test('government cannot approve a milestone before engineer verification',async({page})=>{
  await signIn(page,'officer@projectmitra.local');
  const result=await page.evaluate(async()=>{const r=await fetch('/api/v1/milestones');const p=await r.json();const item=p.data.find((m:{submissionStatus:string;verificationStatus:string})=>m.submissionStatus==='SUBMITTED'&&m.verificationStatus!=='VERIFIED');if(!item)return {found:false,status:0,code:''};const review=await fetch('/api/v1/government/milestones/'+item._id+'/approve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({remarks:'E2E gate check'})});const body=await review.json();return {found:true,status:review.status,code:body.error?.code||''}});
  expect(result.found).toBe(true);expect(result.status).toBe(409);expect(result.code).toBe('ENGINEERING_VERIFICATION_REQUIRED');
});
test('contractor, engineer and officer complete a milestone and prototype fund workflow',async({browser})=>{
  const officer=await browser.newPage();const contractor=await browser.newPage();const engineer=await browser.newPage();
  await signIn(officer,'officer@projectmitra.local');
  const setup=await officer.evaluate(async()=>{const directory=await fetch('/api/v1/users').then(r=>r.json());const c=directory.data.contractors[0]._id;const engineer=directory.data.engineers.find((user:{name:string})=>user.name==='Rohan Kulkarni');if(!engineer)throw new Error('Seed engineer account was not found');const p=await fetch('/api/v1/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'E2E Milestone Workflow '+Date.now(),description:'Automated integration demonstration.',category:'Roads',state:'Delhi',district:'New Delhi',address:'Demo site',latitude:28.6139,longitude:77.2090,budget:2000000,startDate:'2026-01-01',expectedCompletionDate:'2027-12-31',isPublic:false,contractorId:c,engineerIds:[engineer._id]})}).then(r=>r.json());const milestone=await fetch('/api/v1/projects/'+p.data._id+'/milestones',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'E2E Verified Milestone',description:'Workflow validation milestone.',plannedEndDate:'2027-06-30',allocatedAmount:1000000})}).then(r=>r.json());return {projectId:p.data._id,milestoneId:milestone.data._id}});
  await signIn(contractor,'contractor@projectmitra.local');
  const submitted=await contractor.evaluate(async(id)=>{const r=await fetch('/api/v1/contractor/milestones/'+id+'/submit',{method:'POST'});const p=await r.json();return {status:r.status,submission:p.data?.submissionStatus}},setup.milestoneId);
  expect(submitted).toEqual({status:200,submission:'SUBMITTED'});
  await signIn(engineer,'engineer@projectmitra.local');
  const verified=await engineer.evaluate(async(id)=>{const r=await fetch('/api/v1/engineer/milestones/'+id+'/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({verificationStatus:'VERIFIED',remarks:'E2E field inspection completed.'})});const p=await r.json();return {status:r.status,verification:p.data?.verificationStatus}},setup.milestoneId);
  expect(verified).toEqual({status:200,verification:'VERIFIED'});
  const completed=await officer.evaluate(async(id)=>{const review=await fetch('/api/v1/government/milestones/'+id+'/approve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({remarks:'E2E officer review complete.'})});const reviewed=await review.json();const fund=await fetch('/api/v1/funds/transactions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({milestoneId:id,amount:25000,remarks:'E2E prototype ledger check.'})});const transaction=await fund.json();return {reviewStatus:review.status,approval:reviewed.data?.approvalStatus,fundStatus:fund.status,amount:transaction.data?.amount}} ,setup.milestoneId);
  expect(completed).toEqual({reviewStatus:200,approval:'APPROVED',fundStatus:201,amount:25000});
  await Promise.all([officer.close(),contractor.close(),engineer.close()]);
});
test('offline sync is idempotent when the same client submission is retried',async({page})=>{
  await signIn(page,'engineer@projectmitra.local');
  const result=await page.evaluate(async()=>{
    const projectsResponse=await fetch('/api/v1/engineer/assignments');const projectsPayload=await projectsResponse.json();const projectId=projectsPayload.data.items[0]._id;
    const body={clientSubmissionId:crypto.randomUUID(),projectId,reportingDate:new Date().toISOString(),description:'E2E duplicate sync check',progressPercentage:72,completedWork:'Recorded work',pendingWork:'Next phase',coordinates:{latitude:0,longitude:0},locationAccuracy:12,locationVerificationStatus:'VERIFIED',mediaIds:[]};
    const send=()=>fetch('/api/v1/engineer/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const first=await send();const firstBody=await first.json();const second=await send();const secondBody=await second.json();
    return {firstStatus:first.status,firstId:firstBody.data.report._id,secondStatus:second.status,secondId:secondBody.data.report._id,duplicate:secondBody.data.duplicate,serverLocationStatus:firstBody.data.report.locationVerificationStatus};
  });
  expect(result.firstStatus).toBe(201);expect(result.secondStatus).toBe(200);expect(result.firstId).toBe(result.secondId);expect(result.duplicate).toBe(true);expect(result.serverLocationStatus).toBe('OUTSIDE_RADIUS');
});

test('GIS markers render on mobile and the navigation drawer opens and closes',async({page})=>{
  await signIn(page,'officer@projectmitra.local');
  await page.setViewportSize({width:320,height:800});
  await page.goto('/government/map');
  await expect(page.locator('.topbar-title')).toHaveText('Infrastructure map');
  const directApiReachable=await page.evaluate(async()=>{
    try{return (await fetch('/api/v1/health',{credentials:'include'})).ok}catch{return false}
  });
  expect(directApiReachable).toBe(true);
  await expect(page.locator('.leaflet-container')).toBeVisible();
  const markerPaths=page.locator('.leaflet-container path.leaflet-interactive');
  await expect.poll(()=>markerPaths.count()).toBeGreaterThan(0);
  await page.getByLabel('Filter projects by status').selectOption('DELAYED');
  await expect.poll(()=>markerPaths.count()).toBeGreaterThan(0);
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await page.getByRole('button',{name:'Open navigation'}).click();
  await expect(page.getByRole('link',{name:/Infrastructure Map/})).toBeVisible();
  await page.getByRole('button',{name:'PROJECT MANAGEMENT'}).click();
  await page.getByRole('link',{name:/All Projects/}).click();
  await expect(page).toHaveURL(/government\/projects$/);
  await expect(page.locator('.topbar-title')).toHaveText('Project Management');
});

test('assigned contractor receives a live Socket.IO project notification',async({browser})=>{
  const contractor=await browser.newPage();
  const officer=await browser.newPage();
  const socketUrls:string[]=[];
  contractor.on('websocket',socket=>socketUrls.push(socket.url()));
  try{
    await signIn(contractor,'contractor@projectmitra.local');
    await contractor.goto('/notifications');
    await expect.poll(()=>socketUrls.some(url=>url.includes('/socket.io/'))).toBe(true);
    await signIn(officer,'officer@projectmitra.local');
    const projectName='E2E Live Notification '+Date.now();
    const created=await officer.evaluate(async(name)=>{
      const directory=await fetch('/api/v1/users').then(response=>response.json());
      const contractorId=directory.data.contractors[0]._id;
      const response=await fetch('/api/v1/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,description:'Live notification verification.',category:'Roads',state:'Delhi',district:'New Delhi',address:'Demo site',latitude:28.6139,longitude:77.2090,budget:2000000,startDate:'2026-01-01',expectedCompletionDate:'2027-12-31',isPublic:false,contractorId,engineerIds:[]})});
      return {status:response.status};
    },projectName);
    expect(created.status).toBe(201);
    const notification=contractor.getByRole('article').filter({hasText:projectName});
    await expect(notification).toBeVisible({timeout:10000});
    await expect(notification.getByText('New project assignment',{exact:true})).toBeVisible();
    await notification.getByRole('button',{name:'Mark read'}).click();
    await expect(notification.getByRole('button',{name:'Mark read'})).toHaveCount(0);
  }finally{
    await Promise.all([contractor.close(),officer.close()]);
  }
});

test('officials track delay reasons and overdue items escalate to admins',async({browser})=>{
  test.setTimeout(90000);
  const officer=await browser.newPage();const contractor=await browser.newPage();const admin=await browser.newPage();
  try{
    await signIn(officer,'officer@projectmitra.local');
    const projectName='E2E Delay Tracker '+Date.now();
    const project=await officer.evaluate(async(name)=>{
      const directory=await fetch('/api/v1/users').then(response=>response.json());
      const response=await fetch('/api/v1/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,description:'Delay reason workflow verification.',category:'Roads',state:'Delhi',district:'New Delhi',address:'Demo site',latitude:28.6139,longitude:77.2090,budget:2000000,startDate:'2026-01-01',expectedCompletionDate:'2027-12-31',isPublic:false,contractorId:directory.data.contractors[0]._id,engineerIds:[]})});
      const body=await response.json();return {status:response.status,id:body.data?._id,name};
    },projectName);
    expect(project.status).toBe(201);expect(project.id).toBeTruthy();
    const invalidProjectId=await officer.evaluate(async()=>fetch('/api/v1/projects/not-an-object-id/delay-reasons',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(response=>response.status));
    expect(invalidProjectId).toBe(400);
    const invalid=await officer.evaluate(async(id)=>fetch('/api/v1/projects/'+id+'/delay-reasons',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({category:'OTHER',description:'x',responsiblePerson:'',resolutionDeadline:new Date().toISOString()})}).then(response=>response.status),project.id);
    expect(invalid).toBe(400);
    const created=await officer.evaluate(async(id)=>{
      const response=await fetch('/api/v1/projects/'+id+'/delay-reasons',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({category:'MATERIAL_SHORTAGE',description:'Concrete delivery missed the agreed date.',responsiblePerson:'Site supervisor',resolutionDeadline:new Date(Date.now()-60000).toISOString()})});
      const body=await response.json();return {status:response.status,id:body.data?._id};
    },project.id);
    expect(created.status).toBe(201);expect(created.id).toBeTruthy();
    await signIn(contractor,'contractor@projectmitra.local');
    await contractor.goto('/delay-reasons');
    const delayReason=contractor.getByRole('article').filter({hasText:projectName});
    await expect(delayReason.getByText('Concrete delivery missed the agreed date.',{exact:true})).toBeVisible();
    const writeDenied=await contractor.evaluate(async(id)=>fetch('/api/v1/delay-reasons/'+id+'/status',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'RESOLVED'})}).then(response=>response.status),created.id);
    expect(writeDenied).toBe(403);
    await expect.poll(()=>officer.evaluate(async(id)=>{const response=await fetch('/api/v1/delay-reasons');const body=await response.json();const reason=body.data.find((item:{_id:string})=>item._id===id);return {statusCode:response.status,id:reason?._id,status:reason?.status,visibleIds:body.data.map((item:{_id:string})=>item._id)}},created.id),{timeout:10000}).toMatchObject({statusCode:200,id:created.id,status:'ESCALATED'});
    await signIn(admin,'admin@projectmitra.local');
    const notified=await admin.evaluate(async(id)=>{
      const [notifications,audit]=await Promise.all([fetch('/api/v1/notifications').then(response=>response.json()),fetch('/api/v1/government/audit-logs').then(response=>response.json())]);
      return {notification:notifications.data.some((item:{type:string;relatedResourceId?:string})=>item.type==='DELAY_REASON_ESCALATED'&&item.relatedResourceId===id),audit:audit.data.items.some((item:{action:string;resourceId:string})=>item.action==='DELAY_REASON_ESCALATED'&&item.resourceId===id)};
    },created.id);
    expect(notified).toEqual({notification:true,audit:true});
  }finally{await Promise.all([officer.close(),contractor.close(),admin.close()])}
});
