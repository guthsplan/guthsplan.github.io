"""Run with Python 3, mujoco==4.2.0 and numpy. Place Unitree's
g1_29dof_rev_1_0.xml beside this script or pass its path as argv[1].
Writes runs.json. Research examples only. No hardware interface.
"""
from pathlib import Path
import json, sys, math
import xml.etree.ElementTree as ET
import numpy as np
import mujoco as mj

DT = .001
def load(xml):
    m = mj.MjModel.from_xml_string(xml)
    m.opt.timestep = DT
    return m, mj.MjData(m)

def contacts(m,d):
    floor = hand = moment = 0.
    for i,c in enumerate(d.contact):
        f=np.zeros(6)
        mj.mj_contactForce(m,d,i,f)
        a,b=[m.geom(j).name for j in c.geom]
        z=(f[:3] @ c.frame.reshape(3,3))[2]
        if 'floor' in (a,b):
            z *= 1 if a=='floor' else -1
            floor+=z
            moment+=z*c.pos[0]
        if 'table' in (a,b):
            hand+=z if a=='table' else -z
    return floor, hand, moment/floor if floor>1 else None

def save(row):
    return [round(float(v),4) if v is not None else None for v in row]

def g1(force=0,duration=.2,bias=0,feedback=True,reach=0,cap=25,yielding=False):
    tree=ET.parse(sys.argv[1] if len(sys.argv)>1 else 'g1_29dof_rev_1_0.xml')
    root=tree.getroot()
    for e in list(root):
        if e.tag not in ('worldbody','actuator','compiler'): root.remove(e)
    world=root.find('worldbody')
    for extra in root.findall('worldbody')[1:]: root.remove(extra)
    for b in world.iter('body'):
        for e in list(b):
            if e.tag=='site' or (e.tag=='geom' and e.get('size')!='0.005'):
                b.remove(e)
        if b.get('name').endswith('wrist_yaw_link'):
            ET.SubElement(b,'geom',name=b.get('name')[:1]+'pad',type='sphere',size='.035',pos='.085 0 0')
    ET.SubElement(world,'geom',name='floor',type='plane',size='0 0 .1')
    if reach:
        ET.SubElement(world,'geom',name='table',type='box',pos='.46 0 .715',size='.26 .42 .025')
    for j in world.iter('joint'):
        if j.get('type')=='free':continue
        j.set('armature','.035')
        if cap==300 and any(k in j.get('name') for k in ['elbow','wrist','shoulder']): j.set('actuatorfrcrange',f'{-cap} {cap}')
    m,d=load(ET.tostring(root,encoding='unicode'))
    assert m.nu==29 and m.nv==35
    assert m.jnt_range[26,1]>2 and m.body(16).name=='torso_link'
    ref=np.zeros(29)
    ref[[0,6]]=-.15
    ref[[3,9]]=.3
    ref[[4,10]]=-.15
    ref[[16,23]]=[.13,-.13]
    ref[[18,25]]=0 if reach else 1.25
    d.qpos[7:]=ref
    mj.mj_forward(m,d)
    d.qpos[2]+=.035-min(d.xpos[[7,13],2])
    kp=np.array([1500,1300,800,1600,620,500]*2+[900,1100,1100]+[1800,400,250,3000,120,550,100]*2)
    kd=np.array([65,55,26,60,23,20]*2+[30,45,45]+[30,18,10,24,5,10,4]*2)
    rows=[]
    peak=relief=0.
    for i in range(2401):
        t=i*DT
        mj.mj_forward(m,d)
        tilt=math.atan2(d.xmat[1,2],d.xmat[1,8])
        ramp=np.clip((t-.45)/.6,0,1)
        ref[[18,25]]=(reach*ramp-relief) if reach else 1.25
        u=kp*(ref-d.qpos[7:])-kd*d.qvel[6:]+d.qfrc_bias[6:]
        if feedback:
            u[[4,10]]+=120*tilt+28*(d.qvel[0]+bias*(t>=.45))
        d.ctrl[:]=u
        push=force if 450<=i<450+round(duration/DT) else 0
        d.xfrc_applied[16,0]=push
        mj.mj_forward(m,d)
        floor,hand,cop=contacts(m,d)
        peak=max(peak,hand)
        if yielding:
            relief=min(reach*ramp,relief+DT*max(0,min(2.0,(hand-20)*.045)))
        if i%25==0:
            # Rows [t, table Fz, floor Fz, pelvis x cm, pitch deg, CoM x cm, CoP x cm,
            # push, elbow torque, vx, estimated vx, peak Fz, 17 xyz points, 36 qpos, elbow target]
            # Right leg, spine and both arms, with virtual head and toe points.
            def offset(idx,v):return d.xpos[idx]+d.xmat[idx].reshape(3,3)@v
            pts=[d.xpos[1],d.xpos[10],d.xpos[13],offset(13,[.12,0,-.03]),offset(13,[-.05,0,-.03]),
                 d.xpos[16],offset(16,[0,0,.42]),d.xpos[24],d.xpos[27],d.geom('rpad').xpos,
                 d.xpos[4],d.xpos[7],offset(7,[.12,0,-.03]),offset(7,[-.05,0,-.03]),d.xpos[17],d.xpos[20],d.geom('lpad').xpos]
            rows.append(save([t,hand,floor,d.qpos[0]*100,math.degrees(tilt),d.subtree_com[1,0]*100,cop*100 if cop is not None else None,
                              push,d.qfrc_actuator[6+25],d.qvel[0],d.qvel[0]+bias*(t>=.45),peak,*np.ravel(pts),*d.qpos,ref[25]]))
        if i%25==0 and (abs(tilt)>.68 or d.qpos[2]<.52):break
        mj.mj_step(m,d)
    return rows


def arm(ch,v):
    # A massless graphical bar, with specified effective inertia and COM.
    L=v if ch==4 else .30
    mass=v if ch==2 else 1.
    table=ch in (4,5)
    gravity=9.81 if ch==2 else 0
    # Tiny central inertia approximates a point mass. MuJoCo adds m L² at the hinge.
    box='<geom name="table" type="box" size=".26 .2 .02" pos=".30 0 -.045"/>' if table else ''
    m,d=load(f"""<mujoco><option gravity="0 0 {-gravity}"/>
    <worldbody>{box}<body><joint axis="0 1 0"/>
    <inertial pos="{L} 0 0" mass="{mass}" diaginertia="1e-8 1e-8 1e-8"/>
    <geom name="pad" type="sphere" size=".025" pos="{L} 0 0"/>
    </body></worldbody></mujoco>""")
    rows=[]
    d.qpos[0]=-.24 if ch==5 else 0
    peak=0.
    for i in range(1601):
        q=d.qpos[0]
        target={1:0,2:0,3:.55,4:0,5:.18}[ch]
        tau={1:v if i<300 else 0,2:-mass*9.81*L if i>=800 else 0,
             3:30*(target-q)-v*d.qvel[0],4:6,5:v*(target-q)-4*d.qvel[0]}[ch]
        if ch==2: tau=-18*q-3*d.qvel[0]+tau*math.cos(q)
        d.qfrc_applied[0]=np.clip(tau,-25,25)
        mj.mj_forward(m,d)
        f=contacts(m,d)[1]
        peak=max(peak,f)
        if i%20==0:
            rows.append(save([i*DT,q,d.qvel[0],d.qfrc_applied[0],f,peak,target,L,d.qacc[0]]))
        mj.mj_step(m,d)
    return rows

def slide(mu):
    m,d=load(f"""<mujoco><worldbody><geom name="floor" type="plane" size="1 1 .1" friction="{mu}"/>
      <body pos="0 0 .05"><joint type="slide" axis="1 0 0"/><joint type="slide" axis="0 0 1"/>
      <geom type="box" mass="10" size=".12 .1 .05" friction="{mu}"/></body></worldbody></mujoco>""")
    rows=[]
    for i in range(1501):
        d.qfrc_applied[:]=[24 if 200<=i<1200 else 0,60 if 600<=i<1200 else 0]
        mj.mj_forward(m,d)
        if i%20==0:
            N=contacts(m,d)[0]
            rows.append(save([i*DT,d.qpos[0]*100,N,mu*N,*d.qfrc_applied]))
        mj.mj_step(m,d)
    return rows

if __name__=='__main__':
    records={}
    for ch,values in enumerate([[.15,.3,.6],[.5,1,2],[.35,1.5,3.29,7],[.15,.25,.4],[25,80,300],[.3,.5,.8]],1):
        for i,v in enumerate(values):
            rows=slide(v) if ch==6 else arm(ch,v)
            records[f'{ch}-{i}']=rows
            print(ch,v,rows[-1][:6])
    for name,kw in {
        'rest':{},'front':dict(force=30,duration=1.2),'back':dict(force=-30,duration=1.2),
        'short':dict(force=-65,duration=.06),'long':dict(force=-65,duration=.20),
        'plus':dict(bias=.2),'minus':dict(bias=-.2),
        'pd':dict(force=-35,feedback=False),'fb':dict(force=-35),
        **{f'{cap}-{ang}':dict(reach=ang,cap=cap) for cap in [25,300] for ang in [.48,.7,1.]},
        'soft':dict(reach=.7,cap=300,yielding=True)
    }.items():
        r=g1(**kw)
        records[name]=r
        print(name,*[round(x,2) for x in [r[-1][0],r[-1][3],r[-1][4],r[-1][11],max(abs(x[8]) for x in r),min(x[2] for x in r[18:])]])
    assert abs(records['1-1'][15][2]-1) < .001
    assert abs(records['4-0'][-1][4]-40)<.05
    assert records['soft'][-1][11]<records['300-0.7'][-1][11]
    assert len(records)==35 and all(len(row)==100 for row in records['rest'])
    Path(__file__).with_name('runs.json').write_text(json.dumps(records,separators=(',',':'),allow_nan=False))

