// Meowton — motore fisico in C++ (Box2D 2.4.1) compilato in WebAssembly con Emscripten.
// Interfaccia a «maniglie»: ogni oggetto di Box2D è un numero intero (il suo indirizzo), così il lato JavaScript
// (extension/js/engine.js) può ricreare la stessa interfaccia di planck.js e simulator.js resta com'è.
// Licenza di Box2D: MIT (vedi extension/js/lib/box2d.LICENSE.txt).
#include <box2d/box2d.h>
#include <emscripten/bind.h>
#include <emscripten/val.h>
#include <cfloat>
#include <vector>

using namespace emscripten;
typedef unsigned int H;

// Collision Tolerance di Newton → b2_linearSlop (in metri). La variabile sostituisce la costante di Box2D (vedi patch_box2d.sh).
float meowton_linearSlop = 0.005f;

template <class T> static H h(T* p) { return (H)(uintptr_t)p; }
template <class T> static T* p(H x) { return (T*)(uintptr_t)x; }

// ---------- Mondo e callback dei contatti ----------
struct Listener : b2ContactListener {
  val begin = val::null(), end = val::null(), pre = val::null();
  void BeginContact(b2Contact* c) override { if (!begin.isNull()) begin(h(c)); }
  void EndContact(b2Contact* c) override { if (!end.isNull()) end(h(c)); }
  void PreSolve(b2Contact* c, const b2Manifold*) override { if (!pre.isNull()) pre(h(c)); }
};
struct World {
  b2World w;
  Listener l;
  World(float gx, float gy) : w(b2Vec2(gx, gy)) { w.SetContactListener(&l); }
};

H worldCreate(float gx, float gy) { return h(new World(gx, gy)); }
void worldDestroy(H w) { delete p<World>(w); }
void worldSetGravity(H w, float x, float y) { p<World>(w)->w.SetGravity(b2Vec2(x, y)); }
float worldGravityX(H w) { return p<World>(w)->w.GetGravity().x; }
float worldGravityY(H w) { return p<World>(w)->w.GetGravity().y; }
void worldStep(H w, float dt, int vi, int pi) { p<World>(w)->w.Step(dt, vi, pi); }
void worldSetCallbacks(H w, val begin, val end, val pre) {
  World* W = p<World>(w);
  W->l.begin = begin; W->l.end = end; W->l.pre = pre;
}
int worldTouchingCount(H w) {
  int n = 0;
  for (b2Contact* c = p<World>(w)->w.GetContactList(); c; c = c->GetNext()) if (c->IsTouching()) n++;
  return n;
}
H worldFirstContact(H w) { return h(p<World>(w)->w.GetContactList()); }

struct RayCb : b2RayCastCallback {
  val cb = val::null();
  float ReportFixture(b2Fixture* f, const b2Vec2& pt, const b2Vec2& n, float fr) override {
    return cb(h(f), pt.x, pt.y, n.x, n.y, fr).as<float>();
  }
};
void worldRayCast(H w, float x1, float y1, float x2, float y2, val cb) {
  RayCb r; r.cb = cb;
  p<World>(w)->w.RayCast(&r, b2Vec2(x1, y1), b2Vec2(x2, y2));
}

// ---------- Contatti ----------
H contactNext(H c) { return h(p<b2Contact>(c)->GetNext()); }
bool contactIsTouching(H c) { return p<b2Contact>(c)->IsTouching(); }
H contactFixtureA(H c) { return h(p<b2Contact>(c)->GetFixtureA()); }
H contactFixtureB(H c) { return h(p<b2Contact>(c)->GetFixtureB()); }
void contactSetEnabled(H c, bool e) { p<b2Contact>(c)->SetEnabled(e); }

// ---------- Corpi ----------
// tipo: 0 static, 1 kinematic, 2 dynamic
H bodyCreate(H w, int type, float x, float y, float angle, float ld, float ad, float gs, bool fixedRot) {
  b2BodyDef d;
  d.type = type == 0 ? b2_staticBody : type == 1 ? b2_kinematicBody : b2_dynamicBody;
  d.position.Set(x, y); d.angle = angle; d.linearDamping = ld; d.angularDamping = ad;
  d.gravityScale = gs; d.fixedRotation = fixedRot;
  return h(p<World>(w)->w.CreateBody(&d));
}
float bodyX(H b) { return p<b2Body>(b)->GetPosition().x; }
float bodyY(H b) { return p<b2Body>(b)->GetPosition().y; }
float bodyAngle(H b) { return p<b2Body>(b)->GetAngle(); }
float bodyVX(H b) { return p<b2Body>(b)->GetLinearVelocity().x; }
float bodyVY(H b) { return p<b2Body>(b)->GetLinearVelocity().y; }
float bodyW(H b) { return p<b2Body>(b)->GetAngularVelocity(); }
float bodyMass(H b) { return p<b2Body>(b)->GetMass(); }
float bodyInertia(H b) { return p<b2Body>(b)->GetInertia(); }
float bodyWCX(H b) { return p<b2Body>(b)->GetWorldCenter().x; }
float bodyWCY(H b) { return p<b2Body>(b)->GetWorldCenter().y; }
float bodyGravityScale(H b) { return p<b2Body>(b)->GetGravityScale(); }
int bodyType(H b) { b2BodyType t = p<b2Body>(b)->GetType(); return t == b2_staticBody ? 0 : t == b2_kinematicBody ? 1 : 2; }
bool bodyActive(H b) { return p<b2Body>(b)->IsEnabled(); }
void bodySetTransform(H b, float x, float y, float a) { p<b2Body>(b)->SetTransform(b2Vec2(x, y), a); }
void bodySetLinVel(H b, float x, float y) { p<b2Body>(b)->SetLinearVelocity(b2Vec2(x, y)); }
void bodySetAngVel(H b, float w) { p<b2Body>(b)->SetAngularVelocity(w); }
void bodySetAwake(H b, bool a) { p<b2Body>(b)->SetAwake(a); }
void bodySetActive(H b, bool a) { p<b2Body>(b)->SetEnabled(a); }
void bodySetType(H b, int t) { p<b2Body>(b)->SetType(t == 0 ? b2_staticBody : t == 1 ? b2_kinematicBody : b2_dynamicBody); }
void bodySetGravityScale(H b, float g) { p<b2Body>(b)->SetGravityScale(g); }
void bodySetLinDamp(H b, float d) { p<b2Body>(b)->SetLinearDamping(d); }
void bodySetAngDamp(H b, float d) { p<b2Body>(b)->SetAngularDamping(d); }
void bodySetFixedRotation(H b, bool f) { p<b2Body>(b)->SetFixedRotation(f); }
void bodyResetMass(H b) { p<b2Body>(b)->ResetMassData(); }
void bodyApplyForce(H b, float fx, float fy, float px, float py, bool wake) { p<b2Body>(b)->ApplyForce(b2Vec2(fx, fy), b2Vec2(px, py), wake); }
void bodyApplyForceCenter(H b, float fx, float fy, bool wake) { p<b2Body>(b)->ApplyForceToCenter(b2Vec2(fx, fy), wake); }
void bodyApplyTorque(H b, float t, bool wake) { p<b2Body>(b)->ApplyTorque(t, wake); }
void bodyApplyImpulse(H b, float ix, float iy, float px, float py, bool wake) { p<b2Body>(b)->ApplyLinearImpulse(b2Vec2(ix, iy), b2Vec2(px, py), wake); }
H bodyFirstFixture(H b) { return h(p<b2Body>(b)->GetFixtureList()); }

// ---------- Forme (fixture) ----------
static H addFixture(H b, const b2Shape* s, float density, float friction, float restitution, bool sensor, int cat, int mask) {
  b2FixtureDef d;
  d.shape = s; d.density = density; d.friction = friction; d.restitution = restitution; d.isSensor = sensor;
  d.filter.categoryBits = (uint16)cat; d.filter.maskBits = (uint16)mask;
  return h(p<b2Body>(b)->CreateFixture(&d));
}
// una forma troppo piccola o degenere non si crea: restituisce 0 (simulator.js la ignora, come faceva con planck)
static bool validArea(const b2Shape& s) {
  b2MassData md; s.ComputeMass(&md, 1.0f);
  return md.mass > 1e-6f;
}
H bodyAddBox(H b, float hx, float hy, float cx, float cy, float angle, float dn, float fr, float re, bool sn, int cat, int mask) {
  b2PolygonShape s; s.SetAsBox(hx, hy, b2Vec2(cx, cy), angle);
  if (!validArea(s)) return 0;
  return addFixture(b, &s, dn, fr, re, sn, cat, mask);
}
H bodyAddCircle(H b, float cx, float cy, float r, float dn, float fr, float re, bool sn, int cat, int mask) {
  b2CircleShape s; s.m_p.Set(cx, cy); s.m_radius = r;
  if (!validArea(s)) return 0;
  return addFixture(b, &s, dn, fr, re, sn, cat, mask);
}
H bodyAddPolygon(H b, val coords, float dn, float fr, float re, bool sn, int cat, int mask) {
  std::vector<float> v = convertJSArrayToNumberVector<float>(coords);
  int n = (int)v.size() / 2;
  if (n < 3 || n > b2_maxPolygonVertices) return 0;
  b2Vec2 pts[b2_maxPolygonVertices];
  for (int i = 0; i < n; i++) pts[i].Set(v[2 * i], v[2 * i + 1]);
  b2PolygonShape s; s.Set(pts, n);
  if (s.m_count < 3 || !validArea(s)) return 0;
  return addFixture(b, &s, dn, fr, re, sn, cat, mask);
}
H fixtureNext(H f) { return h(p<b2Fixture>(f)->GetNext()); }
H fixtureBody(H f) { return h(p<b2Fixture>(f)->GetBody()); }
bool fixtureIsSensor(H f) { return p<b2Fixture>(f)->IsSensor(); }
void fixtureSetDensity(H f, float d) { p<b2Fixture>(f)->SetDensity(d); }
void fixtureSetFriction(H f, float d) { p<b2Fixture>(f)->SetFriction(d); }
void fixtureSetRestitution(H f, float d) { p<b2Fixture>(f)->SetRestitution(d); }
float fixtureAABB(H f, int which) {
  const b2AABB& a = p<b2Fixture>(f)->GetAABB(0);
  return which == 0 ? a.lowerBound.x : which == 1 ? a.lowerBound.y : which == 2 ? a.upperBound.x : a.upperBound.y;
}
float fixtureArea(H f) { b2MassData md; p<b2Fixture>(f)->GetShape()->ComputeMass(&md, 1.0f); return md.mass; }

// ---------- Giunti ----------
// Le molle di Box2D 2.4 usano rigidità e smorzamento: si convertono da frequenza (Hz) e rapporto di smorzamento, come faceva planck.
H jointDistance(H w, H a, H b, float ax, float ay, float bx, float by, float hz, float damp, float len, bool collide) {
  b2DistanceJointDef d;
  d.Initialize(p<b2Body>(a), p<b2Body>(b), b2Vec2(ax, ay), b2Vec2(bx, by));
  d.length = len; d.collideConnected = collide;
  if (hz > 0) {
    d.minLength = 0; d.maxLength = FLT_MAX;
    b2LinearStiffness(d.stiffness, d.damping, hz, damp, p<b2Body>(a), p<b2Body>(b));
  } else { d.minLength = len; d.maxLength = len; }
  return h(p<World>(w)->w.CreateJoint(&d));
}
H jointRevolute(H w, H a, H b, float ax, float ay, bool limit, float lo, float up, bool motor, float speed, float maxT, bool collide) {
  b2RevoluteJointDef d;
  d.Initialize(p<b2Body>(a), p<b2Body>(b), b2Vec2(ax, ay));
  d.enableLimit = limit; d.lowerAngle = lo; d.upperAngle = up; d.enableMotor = motor; d.motorSpeed = speed; d.maxMotorTorque = maxT;
  d.collideConnected = collide;
  return h(p<World>(w)->w.CreateJoint(&d));
}
H jointPrismatic(H w, H a, H b, float ax, float ay, float axx, float axy, bool limit, float lo, float up, bool motor, float speed, float maxF, bool collide) {
  b2PrismaticJointDef d;
  d.Initialize(p<b2Body>(a), p<b2Body>(b), b2Vec2(ax, ay), b2Vec2(axx, axy));
  d.enableLimit = limit; d.lowerTranslation = lo; d.upperTranslation = up; d.enableMotor = motor; d.motorSpeed = speed; d.maxMotorForce = maxF;
  d.collideConnected = collide;
  return h(p<World>(w)->w.CreateJoint(&d));
}
H jointWheel(H w, H a, H b, float ax, float ay, float axx, float axy, float hz, float damp, bool motor, float speed, float maxT, bool collide) {
  b2WheelJointDef d;
  d.Initialize(p<b2Body>(a), p<b2Body>(b), b2Vec2(ax, ay), b2Vec2(axx, axy));
  b2LinearStiffness(d.stiffness, d.damping, hz, damp, p<b2Body>(a), p<b2Body>(b));
  d.enableMotor = motor; d.motorSpeed = speed; d.maxMotorTorque = maxT; d.collideConnected = collide;
  return h(p<World>(w)->w.CreateJoint(&d));
}
H jointWeld(H w, H a, H b, float ax, float ay, float hz, float damp, bool collide) {
  b2WeldJointDef d;
  d.Initialize(p<b2Body>(a), p<b2Body>(b), b2Vec2(ax, ay));
  if (hz > 0) b2AngularStiffness(d.stiffness, d.damping, hz, damp, p<b2Body>(a), p<b2Body>(b));
  d.collideConnected = collide;
  return h(p<World>(w)->w.CreateJoint(&d));
}
H jointMouse(H w, H ground, H body, float tx, float ty, float maxForce, float hz, float damp) {
  b2MouseJointDef d;
  d.bodyA = p<b2Body>(ground); d.bodyB = p<b2Body>(body); d.target.Set(tx, ty); d.maxForce = maxForce;
  b2LinearStiffness(d.stiffness, d.damping, hz, damp, d.bodyA, d.bodyB);
  return h(p<World>(w)->w.CreateJoint(&d));
}
void mouseSetTarget(H j, float x, float y) { p<b2MouseJoint>(j)->SetTarget(b2Vec2(x, y)); }
void mouseSetSpring(H j, float hz, float damp) {
  b2MouseJoint* m = p<b2MouseJoint>(j);
  float s, d;
  b2LinearStiffness(s, d, hz, damp, m->GetBodyA(), m->GetBodyB());
  m->SetStiffness(s); m->SetDamping(d);
}
void jointDestroy(H w, H j) { p<World>(w)->w.DestroyJoint(p<b2Joint>(j)); }

void setLinearSlop(float v) { meowton_linearSlop = v; }
float getLinearSlop() { return meowton_linearSlop; }

EMSCRIPTEN_BINDINGS(meowton_engine) {
#define F(n) function(#n, &n)
  F(worldCreate); F(worldDestroy); F(worldSetGravity); F(worldGravityX); F(worldGravityY); F(worldStep); F(worldSetCallbacks);
  F(worldTouchingCount); F(worldFirstContact); F(worldRayCast);
  F(contactNext); F(contactIsTouching); F(contactFixtureA); F(contactFixtureB); F(contactSetEnabled);
  F(bodyCreate); F(bodyX); F(bodyY); F(bodyAngle); F(bodyVX); F(bodyVY); F(bodyW); F(bodyMass); F(bodyInertia); F(bodyWCX); F(bodyWCY);
  F(bodyGravityScale); F(bodyType); F(bodyActive); F(bodySetTransform); F(bodySetLinVel); F(bodySetAngVel); F(bodySetAwake);
  F(bodySetActive); F(bodySetType); F(bodySetGravityScale); F(bodySetLinDamp); F(bodySetAngDamp); F(bodySetFixedRotation);
  F(bodyResetMass); F(bodyApplyForce); F(bodyApplyForceCenter); F(bodyApplyTorque); F(bodyApplyImpulse); F(bodyFirstFixture);
  F(bodyAddBox); F(bodyAddCircle); F(bodyAddPolygon);
  F(fixtureNext); F(fixtureBody); F(fixtureIsSensor); F(fixtureSetDensity); F(fixtureSetFriction); F(fixtureSetRestitution);
  F(fixtureAABB); F(fixtureArea);
  F(jointDistance); F(jointRevolute); F(jointPrismatic); F(jointWheel); F(jointWeld); F(jointMouse);
  F(mouseSetTarget); F(mouseSetSpring); F(jointDestroy);
  F(setLinearSlop); F(getLinearSlop);
#undef F
}
