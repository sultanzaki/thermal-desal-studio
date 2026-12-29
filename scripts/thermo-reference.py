"""Builds tests/fixtures/thermo-reference.json: independent reference values for the thermo tests.

Steam: IAPWS-IF97 (python package `iapws`). Seawater: IAPWS-08 (same package), valid 0-80 C, S <= 120 g/kg.
Boiling point elevation: from IAPWS-08 water chemical potential, solving mu_w(T,P,S) = g_vapour(T,P) at fixed P.
Run: pip install iapws scipy && python3 scripts/thermo-reference.py
"""
import json, warnings
from iapws import IAPWS97, SeaWater
from scipy.optimize import brentq

warnings.simplefilter('ignore')
K = 273.15
out = {'steam': [], 'seawater': [], 'bpe': [], 'superheated': [], 'compression': [], 'satliquid': []}

for t in [10, 25, 40, 60, 80, 100, 110, 120]:
    f = IAPWS97(T=t + K, x=0); g = IAPWS97(T=t + K, x=1)
    out['steam'].append({'t': t, 'p_kpa': f.P * 1000, 'hf': f.h, 'hg': g.h, 'hfg': g.h - f.h})

def p_for(t):
    return max(0.101325, IAPWS97(T=t + K, x=0).P)

for t in [10, 25, 40, 60, 80]:
    for s in [0.0, 0.035, 0.07, 0.12]:
        sw = SeaWater(T=t + K, P=p_for(t), S=max(s, 1e-9))
        out['seawater'].append({'t': t, 's': s, 'rho': sw.rho, 'cp': sw.cp, 'h': sw.h})

def bpe(t_sat, s):
    """BPE at the pressure where pure water boils at t_sat."""
    P = IAPWS97(T=t_sat + K, x=0).P
    # Use activity: mu_w(S) - mu_w(0) = Dmu; boiling when g_liq_pure(T,P) + Dmu = g_vap(T,P).
    def resid(T):
        sw = SeaWater(T=T + K, P=P, S=s); sw0 = SeaWater(T=T + K, P=P, S=1e-9)
        dmu = sw.muw - sw0.muw
        # Gibbs energy of each pure phase at (T,P): saturation value plus v*(P - Psat)
        liq = IAPWS97(T=T + K, x=0); vap = IAPWS97(T=T + K, x=1)
        # g along saturation is equal; correct to pressure P with v*(P - Psat)
        gl = liq.h - (T + K) * liq.s + liq.v * (P - liq.P) * 1000
        gv = vap.h - (T + K) * vap.s + vap.v * (P - vap.P) * 1000
        return gl + dmu - gv
    return brentq(resid, t_sat, t_sat + 3, xtol=1e-9) - t_sat

for t in [30, 50, 70]:
    for s in [0.035, 0.07, 0.12]:
        try: out['bpe'].append({'t': t, 's': s, 'bpe': bpe(t, s)})
        except Exception as e: print('bpe fail', t, s, e)

for t, p in [(60, 12), (80, 30), (90, 50), (100, 101.325), (120, 100), (150, 200), (200, 500)]:
    st = IAPWS97(T=t + K, P=p / 1000)
    out['superheated'].append({'t': t, 'p': p, 'h': st.h, 's': st.s, 'v': st.v})
for t in [60, 100, 120, 150, 170, 200]:
    a = IAPWS97(T=t + K, x=0)
    out['satliquid'].append({'t': t, 'h': a.h, 's': a.s})
for t1, p2 in [(50, 25), (60, 40), (70, 60), (40, 20)]:
    a = IAPWS97(T=t1 + K, x=1); b = IAPWS97(P=p2 / 1000, s=a.s)
    out['compression'].append({'t1': t1, 'p2': p2, 'h1': a.h, 'h2s': b.h, 't2s': b.T - K})

json.dump(out, open('tests/fixtures/thermo-reference.json', 'w'), indent=1)
print(json.dumps(out['bpe']))
