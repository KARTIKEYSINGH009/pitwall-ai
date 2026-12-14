#!/usr/bin/env python3
"""Headless lap-based Monte Carlo mirroring Playground.js parameters.

Mirrors: grid pace, tyre offset/deg/cliff (cliff on wear), pace modes,
fuel, dirty air/DRS, pit loss (full), safety cars + bunching, field/AI
plans and AI pace logic. Approximation: gaps evaluated at lap start,
pit loss added to total time. Default circuit Yas Marina (ae-2009):
58 laps, base 86, pitLoss 22, degFactor 0.9, overtake 0.65.
"""
import random, statistics, sys

GRID = [("VER",0.0),("PIA",0.07),("NOR",0.12),("ANT",0.19),("RUS",0.24),
        ("LEC",0.33),("HAM",0.42),("HAD",0.58),("GAS",0.72),("ALO",0.78),
        ("SAI",0.84),("ALB",0.90),("HUL",0.96),("BEA",1.02),("LAW",1.08),
        ("COL",1.14),("STR",1.20),("BOR",1.26),("CAM",1.32),("LIN",1.38),
        ("PER",1.50),("BOT",1.56)]
TYRE = {"S":dict(offset=-0.9,deg=0.095,cliff=15,cliffLoss=0.65),
        "M":dict(offset=-0.45,deg=0.062,cliff=23,cliffLoss=0.5),
        "H":dict(offset=0.0,deg=0.040,cliff=33,cliffLoss=0.4)}
PACE = {"push":dict(delta=-0.34,degMult=1.85),
        "balanced":dict(delta=0.0,degMult=1.0),
        "conserve":dict(delta=0.28,degMult=0.6)}
LAPS, BASE, PIT, DEGF, OVT = 58, 86.0, 22.0, 0.9, 0.65
CLIFF_K = 0.15          # cliffExtra = cliffLoss*(wear-cliff)*CLIFF_K
CLIFF_ON_WEAR = True    # cliff on effective wear, push brings it earlier

def ai_plan():
    # JS aiPlan for Yas Marina (degFactor 0.9): optimal 1-stop M->H
    return [(25,"H")]

def run_race(rng, user, user_start, user_stops, user_pace_fn, sc_react=False):
    ai = "PIA" if user == "VER" else "VER"
    cars = []
    for i,(code,pace) in enumerate(GRID):
        start = user_start if code==user else "M" if code==ai or i<8 else \
            "H" if i%5==3 else "S" if i%3==2 else "M"
        cars.append(dict(code=code,pace=pace+rng.gauss(0,0.08),i=i,time=i*0.012*BASE,
                         compound=start,wear=0.0,age=0,stops=0,
                         plan=([(15+(i%3),"M"),(38+(i%3),"H")] if start=="S"
                               else [(29+(i%4),"M")] if start=="H"
                               else [(24+(i%4),"H")]),mode="balanced",
                         user_stops=list(user_stops),done=set()))
    sc_left = 0
    for lap in range(1, LAPS+1):
        if sc_left>0: sc_left-=1
        elif 4<lap<52 and rng.random()<0.012: sc_left=2
        under_sc = sc_left>0
        order = sorted(cars,key=lambda c:c["time"])
        gap = {c["code"]:(99 if j==0 else c["time"]-order[j-1]["time"])
               for j,c in enumerate(order)}
        gap_behind = {c["code"]:(99 if j==len(order)-1 else order[j+1]["time"]-c["time"])
                      for j,c in enumerate(order)}
        for c in cars:
            is_user, is_ai = c["code"]==user, c["code"]==ai
            # pit decisions at lap start
            pit_to = None
            if is_user:
                for (pl,pc) in c["user_stops"]:
                    if pl==lap and pl not in c["done"]:
                        pit_to=pc; c["done"].add(pl)
                if pit_to is None and sc_react and under_sc and c["wear"]>12 \
                   and lap<LAPS-10 and c["stops"]<2:
                    pit_to="S" if LAPS-lap<20 else "M"
                    c["user_stops"]=[s for s in c["user_stops"] if s[0]>lap+8]
            elif is_ai:
                plan = ai_plan()
                planned = [pc for (pl,pc) in plan if pl==lap]
                worn = c["wear"] >= TYRE[c["compound"]]["cliff"]-0.5
                if (planned or worn) and lap<LAPS-6 and not under_sc:
                    pit_to = planned[0] if planned else ("M" if LAPS-lap>26 else "S")
                if under_sc and c["wear"]>12 and lap<LAPS-10:
                    pit_to="S"
            else:
                worn = c["wear"] > TYRE[c["compound"]]["cliff"]+1
                planned=[pc for (pl,pc) in c["plan"] if pl==lap]
                if under_sc and c["wear"]>12 and lap<LAPS-10 and c["stops"]<2:
                    pit_to="H" if LAPS-lap>18 else "S"
                    c["plan"]=[x for x in c["plan"] if x[0]>lap+8]
                elif (planned or worn) and lap<LAPS-6 and not under_sc:
                    rem=LAPS-lap
                    pit_to = planned[0] if planned else ("M" if rem>26 else "H" if rem>16 else "S")
            if pit_to:
                c["time"] += max(14,PIT+rng.gauss(0,1.2))*(0.55 if under_sc else 1)
                c["compound"]=pit_to; c["wear"]=0.0; c["age"]=0; c["stops"]+=1
            # pace mode
            if is_user: c["mode"]=user_pace_fn(lap,c)
            elif is_ai:
                t=TYRE[c["compound"]]
                close = gap[c["code"]]<1.2 or gap_behind[c["code"]]<0.8
                if close and c["wear"]<t["cliff"]-6: c["mode"]="push"
                elif lap<=10: c["mode"]="conserve"
                elif c["wear"]>t["cliff"]-6 and lap<LAPS-8: c["mode"]="conserve"
                else: c["mode"]="balanced"
            else:
                t=TYRE[c["compound"]]
                if gap[c["code"]]<1.2 and c["wear"]<t["cliff"]-6: c["mode"]="push"
                elif lap<=10: c["mode"]="conserve"
                elif c["wear"]>t["cliff"]-6 and lap<LAPS-8: c["mode"]="conserve"
                else: c["mode"]="balanced"
            t=TYRE[c["compound"]]; pm=PACE[c["mode"]]
            cliff_base = c["wear"] if CLIFF_ON_WEAR else c["age"]
            cliff = t["cliffLoss"]*(cliff_base-t["cliff"])*CLIFF_K if cliff_base>t["cliff"] else 0
            g=gap[c["code"]]
            dirty=(0.42 if g<1.2 else 0.18 if g<2.0 else 0)*(1.25-OVT)
            drs=-0.28*OVT if 0.25<g<1.0 else 0
            lt = BASE + c["pace"] + t["offset"] + t["deg"]*DEGF*c["wear"] \
                 + cliff -0.055*(lap-1) + pm["delta"] + dirty + drs \
                 + (rng.random()-0.5)*0.22
            if under_sc: lt = BASE*1.45
            c["time"]+=lt; c["wear"]+=pm["degMult"]; c["age"]+=1
        if under_sc:  # bunching: compress toward leader
            order=sorted(cars,key=lambda c:c["time"]); lead=order[0]["time"]
            for j,c in enumerate(order):
                c["time"]=min(c["time"], lead + j*1.0 + (c["time"]-lead)*0.55)
    order=sorted(cars,key=lambda c:c["time"])
    return {c["code"]:j+1 for j,c in enumerate(order)}, \
           {c["code"]:c["time"]-order[0]["time"] for c in cars}

def scenario(name,user,start,stops,pace_fn,n=600,seed=42,sc_react=False):
    rng=random.Random(seed); pos=[]; gaps=[]
    for _ in range(n):
        p,g=run_race(rng,user,start,stops,pace_fn,sc_react)
        pos.append(p[user]); gaps.append(g[user])
    print(f"{name:34s} P1 {sum(p==1 for p in pos)/n*100:5.1f}%  "
          f"podium {sum(p<=3 for p in pos)/n*100:5.1f}%  "
          f"avgP {statistics.mean(pos):5.2f}  avgGap {statistics.mean(gaps):6.1f}s")
    return pos

if __name__=="__main__":
    n=int(sys.argv[1]) if len(sys.argv)>1 else 600
    push=lambda lap,c:"push"
    bal=lambda lap,c:"balanced"
    good=lambda lap,c:"conserve" if lap<=12 else "balanced"
    scenario("HAM bad: push, L26S L47M","HAM","M",[(26,"S"),(47,"M")],push,n)
    scenario("HAM bad2: push, 3 stops","HAM","M",[(15,"M"),(30,"M"),(45,"S")],push,n)
    scenario("HAM good: conserve12 L25H","HAM","M",[(25,"H")],good,n,sc_react=True)
    scenario("VER good: conserve12 L25H","VER","M",[(25,"H")],good,n,sc_react=True)
    scenario("VER balanced L25H","VER","M",[(25,"H")],bal,n)
