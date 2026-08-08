# Graph Report - .  (2026-08-07)

## Corpus Check
- Corpus is ~25 896 words - fits in a single context window. You may not need a graph.

## Summary
- 147 nodes · 119 edges · 33 communities detected
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS
- Token cost: 0 input · 0 output
- Edge kinds: contains: 51 · method: 51 · calls: 9 · implements: 5 · imports_from: 2 · imports: 1


## Input Scope
- Requested: auto
- Resolved: committed (source: default-auto)
- Included files: 52 · Candidates: 75
- Excluded: 88 untracked · 273886 ignored · 0 sensitive · 0 missing committed
- Recommendation: Use --scope all or graphify.yaml inputs.corpus for a knowledge-base folder.

## Graph Freshness
- Built from Git commit: `4c13766`
- Compare this hash to `git rev-parse HEAD` before trusting freshness-sensitive graph output.
## God Nodes (most connected - your core abstractions)
1. `ExercisesPage` - 19 edges
2. `AppHeaderComponent` - 11 edges
3. `AuthService` - 7 edges
4. `ToastService` - 6 edges
5. `ProfilePage` - 5 edges
6. `AuthGuard` - 4 edges
7. `SignInPage` - 3 edges
8. `SignUpPage` - 3 edges
9. `SupabaseService` - 3 edges
10. `AppComponent` - 2 edges

## Surprising Connections (you probably didn't know these)
- None detected - all connections are within the same source files.

## Communities

### Community 24 - "Community 24"
Cohesion: 1.00
Nodes (1): config

### Community 11 - "Community 11"
Cohesion: 0.67
Nodes (2): routes, AppRoutingModule

### Community 10 - "Community 10"
Cohesion: 0.67
Nodes (1): AppComponent

### Community 22 - "Community 22"
Cohesion: 1.00
Nodes (1): AppModule

### Community 1 - "Community 1"
Cohesion: 0.17
Nodes (3): AppHeaderComponent, OnInit, OnDestroy

### Community 2 - "Community 2"
Cohesion: 0.22
Nodes (8): DbUser, DbExercise, ExerciseFilterOptions, DbWorkoutProgram, DbWorkoutDay, DbWorkoutExercise, DbBookmark, DbReport

### Community 13 - "Community 13"
Cohesion: 0.67
Nodes (2): routes, DiscoveryPageRoutingModule

### Community 25 - "Community 25"
Cohesion: 1.00
Nodes (1): DiscoveryPageModule

### Community 12 - "Community 12"
Cohesion: 0.67
Nodes (1): DiscoveryPage

### Community 14 - "Community 14"
Cohesion: 0.67
Nodes (2): routes, ExercisesPageRoutingModule

### Community 27 - "Community 27"
Cohesion: 1.00
Nodes (1): ExercisesPageModule

### Community 0 - "Community 0"
Cohesion: 0.12
Nodes (3): ExercisesPage, OnInit, OnDestroy

### Community 16 - "Community 16"
Cohesion: 0.67
Nodes (2): routes, MyProgramsPageRoutingModule

### Community 28 - "Community 28"
Cohesion: 1.00
Nodes (1): MyProgramsPageModule

### Community 15 - "Community 15"
Cohesion: 0.67
Nodes (1): MyProgramsPage

### Community 17 - "Community 17"
Cohesion: 0.67
Nodes (2): routes, ProfilePageRoutingModule

### Community 29 - "Community 29"
Cohesion: 1.00
Nodes (1): ProfilePageModule

### Community 6 - "Community 6"
Cohesion: 0.33
Nodes (1): ProfilePage

### Community 18 - "Community 18"
Cohesion: 0.67
Nodes (2): routes, SignInPageRoutingModule

### Community 30 - "Community 30"
Cohesion: 1.00
Nodes (1): SignInPageModule

### Community 8 - "Community 8"
Cohesion: 0.50
Nodes (1): SignInPage

### Community 19 - "Community 19"
Cohesion: 0.67
Nodes (2): routes, SignUpPageRoutingModule

### Community 31 - "Community 31"
Cohesion: 1.00
Nodes (1): SignUpPageModule

### Community 9 - "Community 9"
Cohesion: 0.50
Nodes (1): SignUpPage

### Community 21 - "Community 21"
Cohesion: 0.67
Nodes (2): routes, TabsPageRoutingModule

### Community 33 - "Community 33"
Cohesion: 1.00
Nodes (1): TabsPageModule

### Community 20 - "Community 20"
Cohesion: 0.67
Nodes (1): TabsPage

### Community 7 - "Community 7"
Cohesion: 0.40
Nodes (2): AuthGuard, CanActivate

### Community 3 - "Community 3"
Cohesion: 0.25
Nodes (1): AuthService

### Community 5 - "Community 5"
Cohesion: 0.40
Nodes (2): SupabaseService, environment

### Community 4 - "Community 4"
Cohesion: 0.36
Nodes (2): ToastType, ToastService

### Community 23 - "Community 23"
Cohesion: 1.00
Nodes (1): SharedModule

### Community 26 - "Community 26"
Cohesion: 1.00
Nodes (1): environment

## Knowledge Gaps
- **36 isolated node(s):** `config`, `routes`, `AppRoutingModule`, `AppModule`, `DbUser` (+31 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **Thin community `Community 24`** (1 nodes): `config`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 11`** (2 nodes): `routes`, `AppRoutingModule`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 10`** (1 nodes): `AppComponent`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 22`** (1 nodes): `AppModule`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 13`** (2 nodes): `routes`, `DiscoveryPageRoutingModule`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 25`** (1 nodes): `DiscoveryPageModule`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 12`** (1 nodes): `DiscoveryPage`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 14`** (2 nodes): `routes`, `ExercisesPageRoutingModule`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 27`** (1 nodes): `ExercisesPageModule`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 16`** (2 nodes): `routes`, `MyProgramsPageRoutingModule`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 28`** (1 nodes): `MyProgramsPageModule`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 15`** (1 nodes): `MyProgramsPage`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 17`** (2 nodes): `routes`, `ProfilePageRoutingModule`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 29`** (1 nodes): `ProfilePageModule`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 6`** (1 nodes): `ProfilePage`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 18`** (2 nodes): `routes`, `SignInPageRoutingModule`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 30`** (1 nodes): `SignInPageModule`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 8`** (1 nodes): `SignInPage`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 19`** (2 nodes): `routes`, `SignUpPageRoutingModule`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 31`** (1 nodes): `SignUpPageModule`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 9`** (1 nodes): `SignUpPage`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 21`** (2 nodes): `routes`, `TabsPageRoutingModule`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 33`** (1 nodes): `TabsPageModule`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 20`** (1 nodes): `TabsPage`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 7`** (2 nodes): `AuthGuard`, `CanActivate`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 3`** (1 nodes): `AuthService`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 5`** (2 nodes): `SupabaseService`, `environment`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 4`** (2 nodes): `ToastType`, `ToastService`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 23`** (1 nodes): `SharedModule`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 26`** (1 nodes): `environment`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **What connects `config`, `routes`, `AppRoutingModule` to the rest of the system?**
  _36 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.12380952380952381 - nodes in this community are weakly interconnected._