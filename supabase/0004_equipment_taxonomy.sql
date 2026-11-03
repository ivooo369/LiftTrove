-- LiftTrove: rewrite equipments + equipment_tags with the detailed taxonomy

begin;


update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = '3_4_Sit-Up';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = '90_90_Hamstring';

update public.exercises
set equipments = ARRAY['ab-machine'], equipment_tags = ARRAY['ab-machine']
where id = 'Ab_Crunch_Machine';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Ab_Roller';

update public.exercises
set equipments = ARRAY['foam-roll'], equipment_tags = ARRAY['foam-roll']
where id = 'Adductor';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Adductor_Groin';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Advanced_Kettlebell_Windmill';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Air_Bike';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'All_Fours_Quad_Stretch';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Alternate_Hammer_Curl';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Alternate_Heel_Touchers';

update public.exercises
set equipments = ARRAY['dumbbell', 'incline-bench'], equipment_tags = ARRAY['dumbbell', 'incline-bench']
where id = 'Alternate_Incline_Dumbbell_Curl';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Alternate_Leg_Diagonal_Bound';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Alternating_Cable_Shoulder_Press';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Alternating_Deltoid_Raise';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Alternating_Floor_Press';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Alternating_Hang_Clean';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Alternating_Kettlebell_Press';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Alternating_Kettlebell_Row';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Alternating_Renegade_Row';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Ankle_Circles';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Ankle_On_The_Knee';

update public.exercises
set equipments = ARRAY['foam-roll'], equipment_tags = ARRAY['foam-roll']
where id = 'Anterior_Tibialis-SMR';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Anti-Gravity_Press';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Arm_Circles';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Arnold_Dumbbell_Press';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Around_The_Worlds';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Atlas_Stone_Trainer';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Atlas_Stones';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Axle_Deadlift';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'Back_Flyes_-_With_Bands';

update public.exercises
set equipments = ARRAY['sled'], equipment_tags = ARRAY['sled']
where id = 'Backward_Drag';

update public.exercises
set equipments = ARRAY['medicine-ball'], equipment_tags = ARRAY['medicine-ball']
where id = 'Backward_Medicine_Ball_Throw';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Balance_Board';

update public.exercises
set equipments = ARRAY['stability-ball'], equipment_tags = ARRAY['stability-ball']
where id = 'Ball_Leg_Curl';

update public.exercises
set equipments = ARRAY['bands', 'pull-up-bar'], equipment_tags = ARRAY['bands', 'pull-up-bar']
where id = 'Band_Assisted_Pull-Up';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'Band_Good_Morning';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'Band_Good_Morning_Pull_Through';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'Band_Hip_Adductions';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'Band_Pull_Apart';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'Band_Skull_Crusher';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Barbell_Ab_Rollout';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Barbell_Ab_Rollout_-_On_Knees';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Barbell_Bench_Press_-_Medium_Grip';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Barbell_Curl';

update public.exercises
set equipments = ARRAY['barbell', 'incline-bench'], equipment_tags = ARRAY['barbell', 'incline-bench']
where id = 'Barbell_Curls_Lying_Against_An_Incline';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Barbell_Deadlift';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Barbell_Full_Squat';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Barbell_Glute_Bridge';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Barbell_Guillotine_Bench_Press';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Barbell_Hack_Squat';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Barbell_Hip_Thrust';

update public.exercises
set equipments = ARRAY['barbell', 'incline-bench'], equipment_tags = ARRAY['barbell', 'incline-bench']
where id = 'Barbell_Incline_Bench_Press_-_Medium_Grip';

update public.exercises
set equipments = ARRAY['barbell', 'incline-bench'], equipment_tags = ARRAY['barbell', 'incline-bench']
where id = 'Barbell_Incline_Shoulder_Raise';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Barbell_Lunge';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Barbell_Rear_Delt_Row';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Barbell_Rollout_from_Bench';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Barbell_Seated_Calf_Raise';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Barbell_Shoulder_Press';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Barbell_Shrug';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Barbell_Shrug_Behind_The_Back';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Barbell_Side_Bend';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Barbell_Side_Split_Squat';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Barbell_Squat';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Barbell_Squat_To_A_Bench';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Barbell_Step_Ups';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Barbell_Walking_Lunge';

update public.exercises
set equipments = ARRAY['battle-ropes'], equipment_tags = ARRAY['battle-ropes']
where id = 'Battling_Ropes';

update public.exercises
set equipments = ARRAY['sled'], equipment_tags = ARRAY['sled']
where id = 'Bear_Crawl_Sled_Drags';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Behind_Head_Chest_Stretch';

update public.exercises
set equipments = ARRAY['bodyweight', 'flat-bench', 'dip-station'], equipment_tags = ARRAY['bodyweight', 'flat-bench', 'dip-station']
where id = 'Bench_Dips';

update public.exercises
set equipments = ARRAY['bodyweight', 'flat-bench'], equipment_tags = ARRAY['bodyweight', 'flat-bench']
where id = 'Bench_Jump';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Bench_Press_-_Powerlifting';

update public.exercises
set equipments = ARRAY['bands', 'flat-bench'], equipment_tags = ARRAY['bands', 'flat-bench']
where id = 'Bench_Press_-_With_Bands';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench', 'chains'], equipment_tags = ARRAY['barbell', 'flat-bench', 'chains']
where id = 'Bench_Press_with_Chains';

update public.exercises
set equipments = ARRAY['flat-bench'], equipment_tags = ARRAY['flat-bench']
where id = 'Bench_Sprint';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Bent-Arm_Barbell_Pullover';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Bent-Arm_Dumbbell_Pullover';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Bent-Knee_Hip_Raise';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Bent_Over_Barbell_Row';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Bent_Over_Dumbbell_Rear_Delt_Raise_With_Head_On_Bench';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Bent_Over_Low-Pulley_Side_Lateral';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Bent_Over_One-Arm_Long_Bar_Row';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Bent_Over_Two-Arm_Long_Bar_Row';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Bent_Over_Two-Dumbbell_Row';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Bent_Over_Two-Dumbbell_Row_With_Palms_In';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Bent_Press';

update public.exercises
set equipments = ARRAY['stationary-bike'], equipment_tags = ARRAY['stationary-bike']
where id = 'Bicycling';

update public.exercises
set equipments = ARRAY['stationary-bike'], equipment_tags = ARRAY['stationary-bike']
where id = 'Bicycling_Stationary';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Board_Press';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Body-Up';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Body_Tricep_Press';

update public.exercises
set equipments = ARRAY['e-z-bar'], equipment_tags = ARRAY['e-z-bar']
where id = 'Bodyweight_Flyes';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Bodyweight_Mid_Row';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Bodyweight_Squat';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Bodyweight_Walking_Lunge';

update public.exercises
set equipments = ARRAY['cable', 'stability-ball'], equipment_tags = ARRAY['cable', 'stability-ball']
where id = 'Bosu_Ball_Cable_Crunch_With_Side_Bends';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Bottoms-Up_Clean_From_The_Hang_Position';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Bottoms_Up';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Box_Jump_Multiple_Response';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Box_Skip';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Box_Squat';

update public.exercises
set equipments = ARRAY['barbell', 'bands'], equipment_tags = ARRAY['barbell', 'bands']
where id = 'Box_Squat_with_Bands';

update public.exercises
set equipments = ARRAY['barbell', 'chains'], equipment_tags = ARRAY['barbell', 'chains']
where id = 'Box_Squat_with_Chains';

update public.exercises
set equipments = ARRAY['foam-roll'], equipment_tags = ARRAY['foam-roll']
where id = 'Brachialis-SMR';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Bradford_Rocky_Presses';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Butt-Ups';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Butt_Lift_Bridge';

update public.exercises
set equipments = ARRAY['pec-fly'], equipment_tags = ARRAY['pec-fly']
where id = 'Butterfly';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Cable_Chest_Press';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Cable_Crossover';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Cable_Crunch';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Cable_Deadlifts';

update public.exercises
set equipments = ARRAY['cable', 'rope'], equipment_tags = ARRAY['cable', 'rope']
where id = 'Cable_Hammer_Curls_-_Rope_Attachment';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Cable_Hip_Adduction';

update public.exercises
set equipments = ARRAY['cable', 'incline-bench'], equipment_tags = ARRAY['cable', 'incline-bench']
where id = 'Cable_Incline_Pushdown';

update public.exercises
set equipments = ARRAY['cable', 'incline-bench'], equipment_tags = ARRAY['cable', 'incline-bench']
where id = 'Cable_Incline_Triceps_Extension';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Cable_Internal_Rotation';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Cable_Iron_Cross';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Cable_Judo_Flip';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Cable_Lying_Triceps_Extension';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Cable_One_Arm_Tricep_Extension';

update public.exercises
set equipments = ARRAY['cable', 'preacher-bench'], equipment_tags = ARRAY['cable', 'preacher-bench']
where id = 'Cable_Preacher_Curl';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Cable_Rear_Delt_Fly';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Cable_Reverse_Crunch';

update public.exercises
set equipments = ARRAY['cable', 'rope'], equipment_tags = ARRAY['cable', 'rope']
where id = 'Cable_Rope_Overhead_Triceps_Extension';

update public.exercises
set equipments = ARRAY['cable', 'rope'], equipment_tags = ARRAY['cable', 'rope']
where id = 'Cable_Rope_Rear-Delt_Rows';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Cable_Russian_Twists';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Cable_Seated_Crunch';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Cable_Seated_Lateral_Raise';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Cable_Shoulder_Press';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Cable_Shrugs';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Cable_Wrist_Curl';

update public.exercises
set equipments = ARRAY['calf-machine'], equipment_tags = ARRAY['calf-machine']
where id = 'Calf-Machine_Shoulder_Shrug';

update public.exercises
set equipments = ARRAY['calf-machine'], equipment_tags = ARRAY['calf-machine']
where id = 'Calf_Press';

update public.exercises
set equipments = ARRAY['calf-machine', 'leg-press'], equipment_tags = ARRAY['calf-machine', 'leg-press']
where id = 'Calf_Press_On_The_Leg_Press_Machine';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Calf_Raise_On_A_Dumbbell';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'Calf_Raises_-_With_Bands';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Calf_Stretch_Elbows_Against_Wall';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Calf_Stretch_Hands_Against_Wall';

update public.exercises
set equipments = ARRAY['foam-roll'], equipment_tags = ARRAY['foam-roll']
where id = 'Calves-SMR';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Car_Deadlift';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Car_Drivers';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Carioca_Quick_Step';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Cat_Stretch';

update public.exercises
set equipments = ARRAY['medicine-ball'], equipment_tags = ARRAY['medicine-ball']
where id = 'Catch_and_Overhead_Throw';

update public.exercises
set equipments = ARRAY['chains'], equipment_tags = ARRAY['chains']
where id = 'Chain_Handle_Extension';

update public.exercises
set equipments = ARRAY['chains'], equipment_tags = ARRAY['chains']
where id = 'Chain_Press';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Chair_Leg_Extended_Stretch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Chair_Lower_Back_Stretch';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Chair_Squat';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Chair_Upper_Body_Stretch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Chest_And_Front_Of_Shoulder_Stretch';

update public.exercises
set equipments = ARRAY['medicine-ball'], equipment_tags = ARRAY['medicine-ball']
where id = 'Chest_Push_from_3_point_stance';

update public.exercises
set equipments = ARRAY['medicine-ball'], equipment_tags = ARRAY['medicine-ball']
where id = 'Chest_Push_multiple_response';

update public.exercises
set equipments = ARRAY['medicine-ball'], equipment_tags = ARRAY['medicine-ball']
where id = 'Chest_Push_single_response';

update public.exercises
set equipments = ARRAY['medicine-ball'], equipment_tags = ARRAY['medicine-ball']
where id = 'Chest_Push_with_Run_Release';

update public.exercises
set equipments = ARRAY['stability-ball'], equipment_tags = ARRAY['stability-ball']
where id = 'Chest_Stretch_on_Stability_Ball';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Childs_Pose';

update public.exercises
set equipments = ARRAY['bodyweight', 'pull-up-bar'], equipment_tags = ARRAY['bodyweight', 'pull-up-bar']
where id = 'Chin-Up';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Chin_To_Chest_Stretch';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Circus_Bell';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Clean';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Clean_Deadlift';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Clean_Pull';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Clean_Shrug';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Clean_and_Jerk';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Clean_and_Press';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Clean_from_Blocks';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Clock_Push-Up';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Close-Grip_Barbell_Bench_Press';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Close-Grip_Dumbbell_Press';

update public.exercises
set equipments = ARRAY['e-z-bar', 'bands'], equipment_tags = ARRAY['e-z-bar', 'bands']
where id = 'Close-Grip_EZ-Bar_Curl_with_Band';

update public.exercises
set equipments = ARRAY['e-z-bar'], equipment_tags = ARRAY['e-z-bar']
where id = 'Close-Grip_EZ-Bar_Press';

update public.exercises
set equipments = ARRAY['barbell', 'e-z-bar'], equipment_tags = ARRAY['barbell', 'e-z-bar']
where id = 'Close-Grip_EZ_Bar_Curl';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Close-Grip_Front_Lat_Pulldown';

update public.exercises
set equipments = ARRAY['bodyweight', 'dumbbell'], equipment_tags = ARRAY['bodyweight', 'dumbbell']
where id = 'Close-Grip_Push-Up_off_of_a_Dumbbell';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Close-Grip_Standing_Barbell_Curl';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Cocoons';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Conans_Wheel';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Concentration_Curls';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Cross-Body_Crunch';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Cross_Body_Hammer_Curl';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'Cross_Over_-_With_Bands';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Crossover_Reverse_Lunge';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Crucifix';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Crunch_-_Hands_Overhead';

update public.exercises
set equipments = ARRAY['bodyweight', 'stability-ball'], equipment_tags = ARRAY['bodyweight', 'stability-ball']
where id = 'Crunch_-_Legs_On_Exercise_Ball';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Crunches';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Cuban_Press';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Dancers_Stretch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Dead_Bug';

update public.exercises
set equipments = ARRAY['barbell', 'bands'], equipment_tags = ARRAY['barbell', 'bands']
where id = 'Deadlift_with_Bands';

update public.exercises
set equipments = ARRAY['barbell', 'chains'], equipment_tags = ARRAY['barbell', 'chains']
where id = 'Deadlift_with_Chains';

update public.exercises
set equipments = ARRAY['barbell', 'decline-bench'], equipment_tags = ARRAY['barbell', 'decline-bench']
where id = 'Decline_Barbell_Bench_Press';

update public.exercises
set equipments = ARRAY['barbell', 'decline-bench'], equipment_tags = ARRAY['barbell', 'decline-bench']
where id = 'Decline_Close-Grip_Bench_To_Skull_Crusher';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Decline_Crunch';

update public.exercises
set equipments = ARRAY['dumbbell', 'decline-bench'], equipment_tags = ARRAY['dumbbell', 'decline-bench']
where id = 'Decline_Dumbbell_Bench_Press';

update public.exercises
set equipments = ARRAY['dumbbell', 'decline-bench'], equipment_tags = ARRAY['dumbbell', 'decline-bench']
where id = 'Decline_Dumbbell_Flyes';

update public.exercises
set equipments = ARRAY['dumbbell', 'decline-bench'], equipment_tags = ARRAY['dumbbell', 'decline-bench']
where id = 'Decline_Dumbbell_Triceps_Extension';

update public.exercises
set equipments = ARRAY['barbell', 'decline-bench', 'e-z-bar'], equipment_tags = ARRAY['barbell', 'decline-bench', 'e-z-bar']
where id = 'Decline_EZ_Bar_Triceps_Extension';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Decline_Oblique_Crunch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Decline_Push-Up';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Decline_Reverse_Crunch';

update public.exercises
set equipments = ARRAY['smith-machine', 'decline-bench'], equipment_tags = ARRAY['smith-machine', 'decline-bench']
where id = 'Decline_Smith_Press';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Deficit_Deadlift';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Depth_Jump_Leap';

update public.exercises
set equipments = ARRAY['dip-machine'], equipment_tags = ARRAY['dip-machine']
where id = 'Dip_Machine';

update public.exercises
set equipments = ARRAY['dip-station'], equipment_tags = ARRAY['dip-station']
where id = 'Dips_-_Chest_Version';

update public.exercises
set equipments = ARRAY['bodyweight', 'dip-station'], equipment_tags = ARRAY['bodyweight', 'dip-station']
where id = 'Dips_-_Triceps_Version';

update public.exercises
set equipments = ARRAY['calf-machine'], equipment_tags = ARRAY['calf-machine']
where id = 'Donkey_Calf_Raises';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Double_Kettlebell_Alternating_Hang_Clean';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Double_Kettlebell_Jerk';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Double_Kettlebell_Push_Press';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Double_Kettlebell_Snatch';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Double_Kettlebell_Windmill';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Double_Leg_Butt_Kick';

update public.exercises
set equipments = ARRAY['stability-ball'], equipment_tags = ARRAY['stability-ball']
where id = 'Downward_Facing_Balance';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Drag_Curl';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Drop_Push';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Dumbbell_Alternate_Bicep_Curl';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Dumbbell_Bench_Press';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Dumbbell_Bench_Press_with_Neutral_Grip';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Dumbbell_Bicep_Curl';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Dumbbell_Clean';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Dumbbell_Floor_Press';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Dumbbell_Flyes';

update public.exercises
set equipments = ARRAY['dumbbell', 'incline-bench'], equipment_tags = ARRAY['dumbbell', 'incline-bench']
where id = 'Dumbbell_Incline_Row';

update public.exercises
set equipments = ARRAY['dumbbell', 'incline-bench'], equipment_tags = ARRAY['dumbbell', 'incline-bench']
where id = 'Dumbbell_Incline_Shoulder_Raise';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Dumbbell_Lunges';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Dumbbell_Lying_One-Arm_Rear_Lateral_Raise';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Dumbbell_Lying_Pronation';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Dumbbell_Lying_Rear_Lateral_Raise';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Dumbbell_Lying_Supination';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Dumbbell_One-Arm_Shoulder_Press';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Dumbbell_One-Arm_Triceps_Extension';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Dumbbell_One-Arm_Upright_Row';

update public.exercises
set equipments = ARRAY['dumbbell', 'incline-bench'], equipment_tags = ARRAY['dumbbell', 'incline-bench']
where id = 'Dumbbell_Prone_Incline_Curl';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Dumbbell_Raise';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Dumbbell_Rear_Lunge';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Dumbbell_Scaption';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Dumbbell_Seated_Box_Jump';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Dumbbell_Seated_One-Leg_Calf_Raise';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Dumbbell_Shoulder_Press';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Dumbbell_Shrug';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Dumbbell_Side_Bend';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Dumbbell_Squat';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Dumbbell_Squat_To_A_Bench';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Dumbbell_Step_Ups';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Dumbbell_Tricep_Extension_-Pronated_Grip';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Dynamic_Back_Stretch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Dynamic_Chest_Stretch';

update public.exercises
set equipments = ARRAY['e-z-bar'], equipment_tags = ARRAY['e-z-bar']
where id = 'EZ-Bar_Curl';

update public.exercises
set equipments = ARRAY['e-z-bar'], equipment_tags = ARRAY['e-z-bar']
where id = 'EZ-Bar_Skullcrusher';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Elbow_Circles';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Elbow_to_Knee';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Elbows_Back';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Elevated_Back_Lunge';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Elevated_Cable_Rows';

update public.exercises
set equipments = ARRAY['elliptical'], equipment_tags = ARRAY['elliptical']
where id = 'Elliptical_Trainer';

update public.exercises
set equipments = ARRAY['stability-ball'], equipment_tags = ARRAY['stability-ball']
where id = 'Exercise_Ball_Crunch';

update public.exercises
set equipments = ARRAY['stability-ball'], equipment_tags = ARRAY['stability-ball']
where id = 'Exercise_Ball_Pull-In';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Extended_Range_One-Arm_Kettlebell_Floor_Press';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'External_Rotation';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'External_Rotation_with_Band';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'External_Rotation_with_Cable';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Face_Pull';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Farmers_Walk';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Fast_Skipping';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Finger_Curls';

update public.exercises
set equipments = ARRAY['cable', 'flat-bench'], equipment_tags = ARRAY['cable', 'flat-bench']
where id = 'Flat_Bench_Cable_Flyes';

update public.exercises
set equipments = ARRAY['bodyweight', 'flat-bench'], equipment_tags = ARRAY['bodyweight', 'flat-bench']
where id = 'Flat_Bench_Leg_Pull-In';

update public.exercises
set equipments = ARRAY['bodyweight', 'flat-bench'], equipment_tags = ARRAY['bodyweight', 'flat-bench']
where id = 'Flat_Bench_Lying_Leg_Raise';

update public.exercises
set equipments = ARRAY['dumbbell', 'incline-bench'], equipment_tags = ARRAY['dumbbell', 'incline-bench']
where id = 'Flexor_Incline_Dumbbell_Curls';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Floor_Glute-Ham_Raise';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Floor_Press';

update public.exercises
set equipments = ARRAY['barbell', 'chains'], equipment_tags = ARRAY['barbell', 'chains']
where id = 'Floor_Press_with_Chains';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Flutter_Kicks';

update public.exercises
set equipments = ARRAY['foam-roll'], equipment_tags = ARRAY['foam-roll']
where id = 'Foot-SMR';

update public.exercises
set equipments = ARRAY['sled'], equipment_tags = ARRAY['sled']
where id = 'Forward_Drag_with_Press';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Frankenstein_Squat';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Freehand_Jump_Squat';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Frog_Hops';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Frog_Sit-Ups';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Front_Barbell_Squat';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Front_Barbell_Squat_To_A_Bench';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Front_Box_Jump';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Front_Cable_Raise';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Front_Cone_Hops_or_hurdle_hops';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Front_Dumbbell_Raise';

update public.exercises
set equipments = ARRAY['dumbbell', 'incline-bench'], equipment_tags = ARRAY['dumbbell', 'incline-bench']
where id = 'Front_Incline_Dumbbell_Raise';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Front_Leg_Raises';

update public.exercises
set equipments = ARRAY['plates'], equipment_tags = ARRAY['plates']
where id = 'Front_Plate_Raise';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Front_Raise_And_Pullover';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Front_Squat_Clean_Grip';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Front_Squats_With_Two_Kettlebells';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Front_Two-Dumbbell_Raise';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Full_Range-Of-Motion_Lat_Pulldown';

update public.exercises
set equipments = ARRAY['pull-up-bar'], equipment_tags = ARRAY['pull-up-bar']
where id = 'Gironda_Sternum_Chins';

update public.exercises
set equipments = ARRAY['glute-ham-raise'], equipment_tags = ARRAY['glute-ham-raise']
where id = 'Glute_Ham_Raise';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Glute_Kickback';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Goblet_Squat';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Good_Morning';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Good_Morning_off_Pins';

update public.exercises
set equipments = ARRAY['bodyweight', 'pull-up-bar'], equipment_tags = ARRAY['bodyweight', 'pull-up-bar']
where id = 'Gorilla_Chin_Crunch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Groin_and_Back_Stretch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Groiners';

update public.exercises
set equipments = ARRAY['hack-squat'], equipment_tags = ARRAY['hack-squat']
where id = 'Hack_Squat';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Hammer_Curls';

update public.exercises
set equipments = ARRAY['dumbbell', 'incline-bench'], equipment_tags = ARRAY['dumbbell', 'incline-bench']
where id = 'Hammer_Grip_Incline_DB_Bench_Press';

update public.exercises
set equipments = ARRAY['foam-roll'], equipment_tags = ARRAY['foam-roll']
where id = 'Hamstring-SMR';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Hamstring_Stretch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Handstand_Push-Ups';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Hang_Clean';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Hang_Clean_-_Below_the_Knees';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Hang_Snatch';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Hang_Snatch_-_Below_Knees';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Hanging_Bar_Good_Morning';

update public.exercises
set equipments = ARRAY['bodyweight', 'pull-up-bar'], equipment_tags = ARRAY['bodyweight', 'pull-up-bar']
where id = 'Hanging_Leg_Raise';

update public.exercises
set equipments = ARRAY['bodyweight', 'pull-up-bar'], equipment_tags = ARRAY['bodyweight', 'pull-up-bar']
where id = 'Hanging_Pike';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Heaving_Snatch_Balance';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Heavy_Bag_Thrust';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'High_Cable_Curls';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Hip_Circles_prone';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'Hip_Extension_with_Bands';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'Hip_Flexion_with_Band';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'Hip_Lift_with_Band';

update public.exercises
set equipments = ARRAY['stability-ball'], equipment_tags = ARRAY['stability-ball']
where id = 'Hug_A_Ball';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Hug_Knees_To_Chest';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Hurdle_Hops';

update public.exercises
set equipments = ARRAY['back-extension'], equipment_tags = ARRAY['back-extension']
where id = 'Hyperextensions_Back_Extensions';

update public.exercises
set equipments = ARRAY['bodyweight', 'back-extension'], equipment_tags = ARRAY['bodyweight', 'back-extension']
where id = 'Hyperextensions_With_No_Hyperextension_Bench';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'IT_Band_and_Glute_Stretch';

update public.exercises
set equipments = ARRAY['foam-roll'], equipment_tags = ARRAY['foam-roll']
where id = 'Iliotibial_Tract-SMR';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Inchworm';

update public.exercises
set equipments = ARRAY['barbell', 'incline-bench'], equipment_tags = ARRAY['barbell', 'incline-bench']
where id = 'Incline_Barbell_Triceps_Extension';

update public.exercises
set equipments = ARRAY['barbell', 'incline-bench'], equipment_tags = ARRAY['barbell', 'incline-bench']
where id = 'Incline_Bench_Pull';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Incline_Cable_Chest_Press';

update public.exercises
set equipments = ARRAY['cable', 'incline-bench'], equipment_tags = ARRAY['cable', 'incline-bench']
where id = 'Incline_Cable_Flye';

update public.exercises
set equipments = ARRAY['dumbbell', 'incline-bench'], equipment_tags = ARRAY['dumbbell', 'incline-bench']
where id = 'Incline_Dumbbell_Bench_With_Palms_Facing_In';

update public.exercises
set equipments = ARRAY['dumbbell', 'incline-bench'], equipment_tags = ARRAY['dumbbell', 'incline-bench']
where id = 'Incline_Dumbbell_Curl';

update public.exercises
set equipments = ARRAY['dumbbell', 'incline-bench'], equipment_tags = ARRAY['dumbbell', 'incline-bench']
where id = 'Incline_Dumbbell_Flyes';

update public.exercises
set equipments = ARRAY['dumbbell', 'incline-bench'], equipment_tags = ARRAY['dumbbell', 'incline-bench']
where id = 'Incline_Dumbbell_Flyes_-_With_A_Twist';

update public.exercises
set equipments = ARRAY['dumbbell', 'incline-bench'], equipment_tags = ARRAY['dumbbell', 'incline-bench']
where id = 'Incline_Dumbbell_Press';

update public.exercises
set equipments = ARRAY['dumbbell', 'incline-bench'], equipment_tags = ARRAY['dumbbell', 'incline-bench']
where id = 'Incline_Hammer_Curls';

update public.exercises
set equipments = ARRAY['dumbbell', 'incline-bench'], equipment_tags = ARRAY['dumbbell', 'incline-bench']
where id = 'Incline_Inner_Biceps_Curl';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Incline_Push-Up';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Incline_Push-Up_Close-Grip';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Incline_Push-Up_Depth_Jump';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Incline_Push-Up_Medium';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Incline_Push-Up_Reverse_Grip';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Incline_Push-Up_Wide';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Intermediate_Groin_Stretch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Intermediate_Hip_Flexor_and_Quad_Stretch';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'Internal_Rotation_with_Band';

update public.exercises
set equipments = ARRAY['bodyweight', 'pull-up-bar'], equipment_tags = ARRAY['bodyweight', 'pull-up-bar']
where id = 'Inverted_Row';

update public.exercises
set equipments = ARRAY['pull-up-bar'], equipment_tags = ARRAY['pull-up-bar']
where id = 'Inverted_Row_with_Straps';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Iron_Cross';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Iron_Crosses_stretch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Isometric_Chest_Squeezes';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Isometric_Neck_Exercise_-_Front_And_Back';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Isometric_Neck_Exercise_-_Sides';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Isometric_Wipers';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'JM_Press';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Jackknife_Sit-Up';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Janda_Sit-Up';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Jefferson_Squats';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Jerk_Balance';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Jerk_Dip_Squat';

update public.exercises
set equipments = ARRAY['treadmill'], equipment_tags = ARRAY['treadmill']
where id = 'Jogging_Treadmill';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Keg_Load';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Kettlebell_Arnold_Press';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Kettlebell_Dead_Clean';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Kettlebell_Figure_8';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Kettlebell_Hang_Clean';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Kettlebell_One-Legged_Deadlift';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Kettlebell_Pass_Between_The_Legs';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Kettlebell_Pirate_Ships';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Kettlebell_Pistol_Squat';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Kettlebell_Seated_Press';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Kettlebell_Seesaw_Press';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Kettlebell_Sumo_High_Pull';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Kettlebell_Thruster';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Kettlebell_Turkish_Get-Up_Lunge_style';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Kettlebell_Turkish_Get-Up_Squat_style';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Kettlebell_Windmill';

update public.exercises
set equipments = ARRAY['rings', 'pull-up-bar'], equipment_tags = ARRAY['rings', 'pull-up-bar']
where id = 'Kipping_Muscle_Up';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Knee_Across_The_Body';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Knee_Circles';

update public.exercises
set equipments = ARRAY['parallel-bars'], equipment_tags = ARRAY['parallel-bars']
where id = 'Knee_Hip_Raise_On_Parallel_Bars';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Knee_Tuck_Jump';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Kneeling_Arm_Drill';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Kneeling_Cable_Crunch_With_Alternating_Oblique_Twists';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Kneeling_Cable_Triceps_Extension';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Kneeling_Forearm_Stretch';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Kneeling_High_Pulley_Row';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Kneeling_Hip_Flexor';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Kneeling_Jump_Squat';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Kneeling_Single-Arm_High_Pulley_Row';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Kneeling_Squat';

update public.exercises
set equipments = ARRAY['barbell', 'landmine'], equipment_tags = ARRAY['barbell', 'landmine']
where id = 'Landmine_180s';

update public.exercises
set equipments = ARRAY['barbell', 'landmine'], equipment_tags = ARRAY['barbell', 'landmine']
where id = 'Landmine_Linear_Jammer';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Lateral_Bound';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Lateral_Box_Jump';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Lateral_Cone_Hops';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'Lateral_Raise_-_With_Bands';

update public.exercises
set equipments = ARRAY['foam-roll'], equipment_tags = ARRAY['foam-roll']
where id = 'Latissimus_Dorsi-SMR';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Leg-Over_Floor_Press';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Leg-Up_Hamstring_Stretch';

update public.exercises
set equipments = ARRAY['leg-extension'], equipment_tags = ARRAY['leg-extension']
where id = 'Leg_Extensions';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Leg_Lift';

update public.exercises
set equipments = ARRAY['leg-press'], equipment_tags = ARRAY['leg-press']
where id = 'Leg_Press';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Leg_Pull-In';

update public.exercises
set equipments = ARRAY['leverage-machine', 'chest-press'], equipment_tags = ARRAY['leverage-machine', 'chest-press']
where id = 'Leverage_Chest_Press';

update public.exercises
set equipments = ARRAY['leverage-machine'], equipment_tags = ARRAY['leverage-machine']
where id = 'Leverage_Deadlift';

update public.exercises
set equipments = ARRAY['leverage-machine', 'chest-press', 'decline-bench'], equipment_tags = ARRAY['leverage-machine', 'chest-press', 'decline-bench']
where id = 'Leverage_Decline_Chest_Press';

update public.exercises
set equipments = ARRAY['leverage-machine', 'seated-row'], equipment_tags = ARRAY['leverage-machine', 'seated-row']
where id = 'Leverage_High_Row';

update public.exercises
set equipments = ARRAY['leverage-machine', 'chest-press', 'incline-bench'], equipment_tags = ARRAY['leverage-machine', 'chest-press', 'incline-bench']
where id = 'Leverage_Incline_Chest_Press';

update public.exercises
set equipments = ARRAY['leverage-machine', 'seated-row'], equipment_tags = ARRAY['leverage-machine', 'seated-row']
where id = 'Leverage_Iso_Row';

update public.exercises
set equipments = ARRAY['leverage-machine', 'shoulder-press'], equipment_tags = ARRAY['leverage-machine', 'shoulder-press']
where id = 'Leverage_Shoulder_Press';

update public.exercises
set equipments = ARRAY['leverage-machine'], equipment_tags = ARRAY['leverage-machine']
where id = 'Leverage_Shrug';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Linear_3-Part_Start_Technique';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Linear_Acceleration_Wall_Drill';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Linear_Depth_Jump';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Log_Lift';

update public.exercises
set equipments = ARRAY['rope'], equipment_tags = ARRAY['rope']
where id = 'London_Bridges';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Looking_At_Ceiling';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Low_Cable_Crossover';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Low_Cable_Triceps_Extension';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Low_Pulley_Row_To_Neck';

update public.exercises
set equipments = ARRAY['foam-roll'], equipment_tags = ARRAY['foam-roll']
where id = 'Lower_Back-SMR';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Lower_Back_Curl';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Lunge_Pass_Through';

update public.exercises
set equipments = ARRAY['smith-machine'], equipment_tags = ARRAY['smith-machine']
where id = 'Lunge_Sprint';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Lying_Bent_Leg_Groin';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Lying_Cable_Curl';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Lying_Cambered_Barbell_Row';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Lying_Close-Grip_Bar_Curl_On_High_Pulley';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Lying_Close-Grip_Barbell_Triceps_Extension_Behind_The_Head';

update public.exercises
set equipments = ARRAY['e-z-bar', 'flat-bench', 'barbell'], equipment_tags = ARRAY['e-z-bar', 'flat-bench', 'barbell']
where id = 'Lying_Close-Grip_Barbell_Triceps_Press_To_Chin';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Lying_Crossover';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Lying_Dumbbell_Tricep_Extension';

update public.exercises
set equipments = ARRAY['plates'], equipment_tags = ARRAY['plates']
where id = 'Lying_Face_Down_Plate_Neck_Resistance';

update public.exercises
set equipments = ARRAY['plates'], equipment_tags = ARRAY['plates']
where id = 'Lying_Face_Up_Plate_Neck_Resistance';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Lying_Glute';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Lying_Hamstring';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Lying_High_Bench_Barbell_Curl';

update public.exercises
set equipments = ARRAY['leg-curl'], equipment_tags = ARRAY['leg-curl']
where id = 'Lying_Leg_Curls';

update public.exercises
set equipments = ARRAY['leverage-machine'], equipment_tags = ARRAY['leverage-machine']
where id = 'Lying_Machine_Squat';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Lying_One-Arm_Lateral_Raise';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Lying_Prone_Quadriceps';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Lying_Rear_Delt_Raise';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Lying_Supine_Dumbbell_Curl';

update public.exercises
set equipments = ARRAY['seated-row'], equipment_tags = ARRAY['seated-row']
where id = 'Lying_T-Bar_Row';

update public.exercises
set equipments = ARRAY['e-z-bar', 'flat-bench'], equipment_tags = ARRAY['e-z-bar', 'flat-bench']
where id = 'Lying_Triceps_Press';

update public.exercises
set equipments = ARRAY['chest-press', 'flat-bench'], equipment_tags = ARRAY['chest-press', 'flat-bench']
where id = 'Machine_Bench_Press';

update public.exercises
set equipments = ARRAY['bicep-curl-machine'], equipment_tags = ARRAY['bicep-curl-machine']
where id = 'Machine_Bicep_Curl';

update public.exercises
set equipments = ARRAY['bicep-curl-machine', 'preacher-bench'], equipment_tags = ARRAY['bicep-curl-machine', 'preacher-bench']
where id = 'Machine_Preacher_Curls';

update public.exercises
set equipments = ARRAY['shoulder-press'], equipment_tags = ARRAY['shoulder-press']
where id = 'Machine_Shoulder_Military_Press';

update public.exercises
set equipments = ARRAY['triceps-extension-machine'], equipment_tags = ARRAY['triceps-extension-machine']
where id = 'Machine_Triceps_Extension';

update public.exercises
set equipments = ARRAY['medicine-ball'], equipment_tags = ARRAY['medicine-ball']
where id = 'Medicine_Ball_Chest_Pass';

update public.exercises
set equipments = ARRAY['medicine-ball'], equipment_tags = ARRAY['medicine-ball']
where id = 'Medicine_Ball_Full_Twist';

update public.exercises
set equipments = ARRAY['medicine-ball'], equipment_tags = ARRAY['medicine-ball']
where id = 'Medicine_Ball_Scoop_Throw';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Middle_Back_Shrug';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Middle_Back_Stretch';

update public.exercises
set equipments = ARRAY['pull-up-bar'], equipment_tags = ARRAY['pull-up-bar']
where id = 'Mixed_Grip_Chin';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'Monster_Walk';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Mountain_Climbers';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Moving_Claw_Series';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Muscle_Snatch';

update public.exercises
set equipments = ARRAY['rings', 'pull-up-bar'], equipment_tags = ARRAY['rings', 'pull-up-bar']
where id = 'Muscle_Up';

update public.exercises
set equipments = ARRAY['hack-squat'], equipment_tags = ARRAY['hack-squat']
where id = 'Narrow_Stance_Hack_Squats';

update public.exercises
set equipments = ARRAY['leg-press'], equipment_tags = ARRAY['leg-press']
where id = 'Narrow_Stance_Leg_Press';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Narrow_Stance_Squats';

update public.exercises
set equipments = ARRAY['bodyweight', 'glute-ham-raise'], equipment_tags = ARRAY['bodyweight', 'glute-ham-raise']
where id = 'Natural_Glute_Ham_Raise';

update public.exercises
set equipments = ARRAY['foam-roll'], equipment_tags = ARRAY['foam-roll']
where id = 'Neck-SMR';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Neck_Press';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Oblique_Crunches';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Oblique_Crunches_-_On_The_Floor';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Olympic_Squat';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'On-Your-Back_Quad_Stretch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'On_Your_Side_Quad_Stretch';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'One-Arm_Dumbbell_Row';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'One-Arm_Flat_Bench_Dumbbell_Flye';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'One-Arm_High-Pulley_Cable_Side_Bends';

update public.exercises
set equipments = ARRAY['dumbbell', 'incline-bench'], equipment_tags = ARRAY['dumbbell', 'incline-bench']
where id = 'One-Arm_Incline_Lateral_Raise';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'One-Arm_Kettlebell_Clean';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'One-Arm_Kettlebell_Clean_and_Jerk';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'One-Arm_Kettlebell_Floor_Press';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'One-Arm_Kettlebell_Jerk';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'One-Arm_Kettlebell_Military_Press_To_The_Side';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'One-Arm_Kettlebell_Para_Press';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'One-Arm_Kettlebell_Push_Press';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'One-Arm_Kettlebell_Row';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'One-Arm_Kettlebell_Snatch';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'One-Arm_Kettlebell_Split_Jerk';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'One-Arm_Kettlebell_Split_Snatch';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'One-Arm_Kettlebell_Swings';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'One-Arm_Long_Bar_Row';

update public.exercises
set equipments = ARRAY['medicine-ball'], equipment_tags = ARRAY['medicine-ball']
where id = 'One-Arm_Medicine_Ball_Slam';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'One-Arm_Open_Palm_Kettlebell_Clean';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'One-Arm_Overhead_Kettlebell_Squats';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'One-Arm_Side_Deadlift';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'One-Arm_Side_Laterals';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'One-Legged_Cable_Kickback';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'One_Arm_Against_Wall';

update public.exercises
set equipments = ARRAY['pull-up-bar'], equipment_tags = ARRAY['pull-up-bar']
where id = 'One_Arm_Chin-Up';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'One_Arm_Dumbbell_Bench_Press';

update public.exercises
set equipments = ARRAY['dumbbell', 'preacher-bench'], equipment_tags = ARRAY['dumbbell', 'preacher-bench']
where id = 'One_Arm_Dumbbell_Preacher_Curl';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'One_Arm_Floor_Press';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'One_Arm_Lat_Pulldown';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'One_Arm_Pronated_Dumbbell_Triceps_Extension';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'One_Arm_Supinated_Dumbbell_Triceps_Extension';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'One_Half_Locust';

update public.exercises
set equipments = ARRAY['pull-up-bar'], equipment_tags = ARRAY['pull-up-bar']
where id = 'One_Handed_Hang';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'One_Knee_To_Chest';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'One_Leg_Barbell_Squat';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Open_Palm_Kettlebell_Clean';

update public.exercises
set equipments = ARRAY['plates'], equipment_tags = ARRAY['plates']
where id = 'Otis-Up';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Overhead_Cable_Curl';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Overhead_Lat';

update public.exercises
set equipments = ARRAY['medicine-ball'], equipment_tags = ARRAY['medicine-ball']
where id = 'Overhead_Slam';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Overhead_Squat';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Overhead_Stretch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Overhead_Triceps';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Pallof_Press';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Pallof_Press_With_Rotation';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Palms-Down_Dumbbell_Wrist_Curl_Over_A_Bench';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Palms-Down_Wrist_Curl_Over_A_Bench';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Palms-Up_Barbell_Wrist_Curl_Over_A_Bench';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Palms-Up_Dumbbell_Wrist_Curl_Over_A_Bench';

update public.exercises
set equipments = ARRAY['parallel-bars', 'dip-station'], equipment_tags = ARRAY['parallel-bars', 'dip-station']
where id = 'Parallel_Bar_Dip';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Pelvic_Tilt_Into_Bridge';

update public.exercises
set equipments = ARRAY['foam-roll'], equipment_tags = ARRAY['foam-roll']
where id = 'Peroneals-SMR';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Peroneals_Stretch';

update public.exercises
set equipments = ARRAY['stability-ball'], equipment_tags = ARRAY['stability-ball']
where id = 'Physioball_Hip_Bridge';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Pin_Presses';

update public.exercises
set equipments = ARRAY['foam-roll'], equipment_tags = ARRAY['foam-roll']
where id = 'Piriformis-SMR';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Plank';

update public.exercises
set equipments = ARRAY['plates'], equipment_tags = ARRAY['plates']
where id = 'Plate_Pinch';

update public.exercises
set equipments = ARRAY['plates'], equipment_tags = ARRAY['plates']
where id = 'Plate_Twist';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Platform_Hamstring_Slides';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Plie_Dumbbell_Squat';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Plyo_Kettlebell_Pushups';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Plyo_Push-up';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Posterior_Tibialis_Stretch';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Power_Clean';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Power_Clean_from_Blocks';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Power_Jerk';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Power_Partials';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Power_Snatch';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Power_Snatch_from_Blocks';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Power_Stairs';

update public.exercises
set equipments = ARRAY['barbell', 'preacher-bench'], equipment_tags = ARRAY['barbell', 'preacher-bench']
where id = 'Preacher_Curl';

update public.exercises
set equipments = ARRAY['dumbbell', 'preacher-bench'], equipment_tags = ARRAY['dumbbell', 'preacher-bench']
where id = 'Preacher_Hammer_Dumbbell_Curl';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Press_Sit-Up';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Prone_Manual_Hamstring';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Prowler_Sprint';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Pull_Through';

update public.exercises
set equipments = ARRAY['bodyweight', 'pull-up-bar'], equipment_tags = ARRAY['bodyweight', 'pull-up-bar']
where id = 'Pullups';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Push-Up_Wide';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Push-Ups_-_Close_Triceps_Position';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Push-Ups_With_Feet_Elevated';

update public.exercises
set equipments = ARRAY['stability-ball'], equipment_tags = ARRAY['stability-ball']
where id = 'Push-Ups_With_Feet_On_An_Exercise_Ball';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Push_Press';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Push_Press_-_Behind_the_Neck';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Push_Up_to_Side_Plank';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Pushups';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Pushups_Close_and_Wide_Hand_Positions';

update public.exercises
set equipments = ARRAY['stability-ball'], equipment_tags = ARRAY['stability-ball']
where id = 'Pyramid';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Quad_Stretch';

update public.exercises
set equipments = ARRAY['foam-roll'], equipment_tags = ARRAY['foam-roll']
where id = 'Quadriceps-SMR';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Quick_Leap';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Rack_Delivery';

update public.exercises
set equipments = ARRAY['barbell', 'bands'], equipment_tags = ARRAY['barbell', 'bands']
where id = 'Rack_Pull_with_Bands';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Rack_Pulls';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Rear_Leg_Raises';

update public.exercises
set equipments = ARRAY['stationary-bike'], equipment_tags = ARRAY['stationary-bike']
where id = 'Recumbent_Bike';

update public.exercises
set equipments = ARRAY['medicine-ball'], equipment_tags = ARRAY['medicine-ball']
where id = 'Return_Push_from_Stance';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench', 'bands'], equipment_tags = ARRAY['barbell', 'flat-bench', 'bands']
where id = 'Reverse_Band_Bench_Press';

update public.exercises
set equipments = ARRAY['barbell', 'bands'], equipment_tags = ARRAY['barbell', 'bands']
where id = 'Reverse_Band_Box_Squat';

update public.exercises
set equipments = ARRAY['barbell', 'bands'], equipment_tags = ARRAY['barbell', 'bands']
where id = 'Reverse_Band_Deadlift';

update public.exercises
set equipments = ARRAY['barbell', 'bands'], equipment_tags = ARRAY['barbell', 'bands']
where id = 'Reverse_Band_Power_Squat';

update public.exercises
set equipments = ARRAY['barbell', 'bands'], equipment_tags = ARRAY['barbell', 'bands']
where id = 'Reverse_Band_Sumo_Deadlift';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Reverse_Barbell_Curl';

update public.exercises
set equipments = ARRAY['e-z-bar', 'preacher-bench', 'barbell'], equipment_tags = ARRAY['e-z-bar', 'preacher-bench', 'barbell']
where id = 'Reverse_Barbell_Preacher_Curls';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Reverse_Cable_Curl';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Reverse_Crunch';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Reverse_Flyes';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Reverse_Flyes_With_External_Rotation';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Reverse_Grip_Bent-Over_Rows';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Reverse_Grip_Triceps_Pushdown';

update public.exercises
set equipments = ARRAY['reverse-hyper'], equipment_tags = ARRAY['reverse-hyper']
where id = 'Reverse_Hyperextension';

update public.exercises
set equipments = ARRAY['pec-fly'], equipment_tags = ARRAY['pec-fly']
where id = 'Reverse_Machine_Flyes';

update public.exercises
set equipments = ARRAY['plates'], equipment_tags = ARRAY['plates']
where id = 'Reverse_Plate_Curls';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Reverse_Triceps_Bench_Press';

update public.exercises
set equipments = ARRAY['foam-roll'], equipment_tags = ARRAY['foam-roll']
where id = 'Rhomboids-SMR';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Rickshaw_Carry';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Rickshaw_Deadlift';

update public.exercises
set equipments = ARRAY['rings', 'dip-station'], equipment_tags = ARRAY['rings', 'dip-station']
where id = 'Ring_Dips';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Rocket_Jump';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Rocking_Standing_Calf_Raise';

update public.exercises
set equipments = ARRAY['pull-up-bar'], equipment_tags = ARRAY['pull-up-bar']
where id = 'Rocky_Pull-Ups_Pulldowns';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Romanian_Deadlift';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Romanian_Deadlift_from_Deficit';

update public.exercises
set equipments = ARRAY['rope'], equipment_tags = ARRAY['rope']
where id = 'Rope_Climb';

update public.exercises
set equipments = ARRAY['cable', 'rope'], equipment_tags = ARRAY['cable', 'rope']
where id = 'Rope_Crunch';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Rope_Jumping';

update public.exercises
set equipments = ARRAY['cable', 'rope'], equipment_tags = ARRAY['cable', 'rope']
where id = 'Rope_Straight-Arm_Pulldown';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Round_The_World_Shoulder_Stretch';

update public.exercises
set equipments = ARRAY['rowing-machine'], equipment_tags = ARRAY['rowing-machine']
where id = 'Rowing_Stationary';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Runners_Stretch';

update public.exercises
set equipments = ARRAY['treadmill'], equipment_tags = ARRAY['treadmill']
where id = 'Running_Treadmill';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Russian_Twist';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Sandbag_Load';

update public.exercises
set equipments = ARRAY['bodyweight', 'pull-up-bar'], equipment_tags = ARRAY['bodyweight', 'pull-up-bar']
where id = 'Scapular_Pull-Up';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Scissor_Kick';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Scissors_Jump';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'Seated_Band_Hamstring_Curl';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Seated_Barbell_Military_Press';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Seated_Barbell_Twist';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Seated_Bent-Over_One-Arm_Dumbbell_Triceps_Extension';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Seated_Bent-Over_Rear_Delt_Raise';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Seated_Bent-Over_Two-Arm_Dumbbell_Triceps_Extension';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Seated_Biceps';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Seated_Cable_Rows';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Seated_Cable_Shoulder_Press';

update public.exercises
set equipments = ARRAY['calf-machine'], equipment_tags = ARRAY['calf-machine']
where id = 'Seated_Calf_Raise';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Seated_Calf_Stretch';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Seated_Close-Grip_Concentration_Barbell_Curl';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Seated_Dumbbell_Curl';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Seated_Dumbbell_Inner_Biceps_Curl';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Seated_Dumbbell_Palms-Down_Wrist_Curl';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Seated_Dumbbell_Palms-Up_Wrist_Curl';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Seated_Dumbbell_Press';

update public.exercises
set equipments = ARRAY['bodyweight', 'flat-bench'], equipment_tags = ARRAY['bodyweight', 'flat-bench']
where id = 'Seated_Flat_Bench_Leg_Pull-In';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Seated_Floor_Hamstring_Stretch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Seated_Front_Deltoid';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Seated_Glute';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Seated_Good_Mornings';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Seated_Hamstring';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Seated_Hamstring_and_Calf_Stretch';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Seated_Head_Harness_Neck_Resistance';

update public.exercises
set equipments = ARRAY['leg-curl'], equipment_tags = ARRAY['leg-curl']
where id = 'Seated_Leg_Curl';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Seated_Leg_Tucks';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Seated_One-Arm_Dumbbell_Palms-Down_Wrist_Curl';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Seated_One-Arm_Dumbbell_Palms-Up_Wrist_Curl';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Seated_One-arm_Cable_Pulley_Rows';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Seated_Overhead_Stretch';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Seated_Palm-Up_Barbell_Wrist_Curl';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Seated_Palms-Down_Barbell_Wrist_Curl';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Seated_Side_Lateral_Raise';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Seated_Triceps_Press';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Seated_Two-Arm_Palms-Up_Low-Pulley_Wrist_Curl';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'See-Saw_Press_Alternating_Side_Press';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Shotgun_Row';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Shoulder_Circles';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'Shoulder_Press_-_With_Bands';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Shoulder_Raise';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Shoulder_Stretch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Side-Lying_Floor_Stretch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Side_Bridge';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Side_Hop-Sprint';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Side_Jackknife';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Side_Lateral_Raise';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Side_Laterals_to_Front_Raise';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Side_Leg_Raises';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Side_Lying_Groin_Stretch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Side_Neck_Stretch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Side_Standing_Long_Jump';

update public.exercises
set equipments = ARRAY['pull-up-bar'], equipment_tags = ARRAY['pull-up-bar']
where id = 'Side_To_Side_Chins';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Side_Wrist_Pull';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Side_to_Side_Box_Shuffle';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Single-Arm_Cable_Crossover';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Single-Arm_Linear_Jammer';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Single-Arm_Push-Up';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Single-Cone_Sprint_Drill';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Single-Leg_High_Box_Squat';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Single-Leg_Hop_Progression';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Single-Leg_Lateral_Hop';

update public.exercises
set equipments = ARRAY['leg-extension'], equipment_tags = ARRAY['leg-extension']
where id = 'Single-Leg_Leg_Extension';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Single-Leg_Stride_Jump';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Single_Dumbbell_Raise';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Single_Leg_Butt_Kick';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Single_Leg_Glute_Bridge';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Single_Leg_Push-off';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Sit-Up';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Sit_Squats';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Skating';

update public.exercises
set equipments = ARRAY['sled'], equipment_tags = ARRAY['sled']
where id = 'Sled_Drag_-_Harness';

update public.exercises
set equipments = ARRAY['sled'], equipment_tags = ARRAY['sled']
where id = 'Sled_Overhead_Backward_Walk';

update public.exercises
set equipments = ARRAY['sled'], equipment_tags = ARRAY['sled']
where id = 'Sled_Overhead_Triceps_Extension';

update public.exercises
set equipments = ARRAY['sled'], equipment_tags = ARRAY['sled']
where id = 'Sled_Push';

update public.exercises
set equipments = ARRAY['sled'], equipment_tags = ARRAY['sled']
where id = 'Sled_Reverse_Flye';

update public.exercises
set equipments = ARRAY['sled'], equipment_tags = ARRAY['sled']
where id = 'Sled_Row';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Sledgehammer_Swings';

update public.exercises
set equipments = ARRAY['barbell', 'incline-bench', 'smith-machine'], equipment_tags = ARRAY['barbell', 'incline-bench', 'smith-machine']
where id = 'Smith_Incline_Shoulder_Raise';

update public.exercises
set equipments = ARRAY['smith-machine'], equipment_tags = ARRAY['smith-machine']
where id = 'Smith_Machine_Behind_the_Back_Shrug';

update public.exercises
set equipments = ARRAY['smith-machine', 'flat-bench'], equipment_tags = ARRAY['smith-machine', 'flat-bench']
where id = 'Smith_Machine_Bench_Press';

update public.exercises
set equipments = ARRAY['smith-machine'], equipment_tags = ARRAY['smith-machine']
where id = 'Smith_Machine_Bent_Over_Row';

update public.exercises
set equipments = ARRAY['smith-machine', 'calf-machine'], equipment_tags = ARRAY['smith-machine', 'calf-machine']
where id = 'Smith_Machine_Calf_Raise';

update public.exercises
set equipments = ARRAY['smith-machine', 'flat-bench'], equipment_tags = ARRAY['smith-machine', 'flat-bench']
where id = 'Smith_Machine_Close-Grip_Bench_Press';

update public.exercises
set equipments = ARRAY['smith-machine', 'decline-bench'], equipment_tags = ARRAY['smith-machine', 'decline-bench']
where id = 'Smith_Machine_Decline_Press';

update public.exercises
set equipments = ARRAY['smith-machine'], equipment_tags = ARRAY['smith-machine']
where id = 'Smith_Machine_Hang_Power_Clean';

update public.exercises
set equipments = ARRAY['smith-machine'], equipment_tags = ARRAY['smith-machine']
where id = 'Smith_Machine_Hip_Raise';

update public.exercises
set equipments = ARRAY['smith-machine', 'incline-bench'], equipment_tags = ARRAY['smith-machine', 'incline-bench']
where id = 'Smith_Machine_Incline_Bench_Press';

update public.exercises
set equipments = ARRAY['smith-machine', 'leg-press'], equipment_tags = ARRAY['smith-machine', 'leg-press']
where id = 'Smith_Machine_Leg_Press';

update public.exercises
set equipments = ARRAY['smith-machine'], equipment_tags = ARRAY['smith-machine']
where id = 'Smith_Machine_One-Arm_Upright_Row';

update public.exercises
set equipments = ARRAY['smith-machine', 'shoulder-press'], equipment_tags = ARRAY['smith-machine', 'shoulder-press']
where id = 'Smith_Machine_Overhead_Shoulder_Press';

update public.exercises
set equipments = ARRAY['smith-machine'], equipment_tags = ARRAY['smith-machine']
where id = 'Smith_Machine_Pistol_Squat';

update public.exercises
set equipments = ARRAY['smith-machine', 'calf-machine'], equipment_tags = ARRAY['smith-machine', 'calf-machine']
where id = 'Smith_Machine_Reverse_Calf_Raises';

update public.exercises
set equipments = ARRAY['smith-machine'], equipment_tags = ARRAY['smith-machine']
where id = 'Smith_Machine_Squat';

update public.exercises
set equipments = ARRAY['smith-machine'], equipment_tags = ARRAY['smith-machine']
where id = 'Smith_Machine_Stiff-Legged_Deadlift';

update public.exercises
set equipments = ARRAY['smith-machine'], equipment_tags = ARRAY['smith-machine']
where id = 'Smith_Machine_Upright_Row';

update public.exercises
set equipments = ARRAY['smith-machine'], equipment_tags = ARRAY['smith-machine']
where id = 'Smith_Single-Leg_Split_Squat';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Snatch';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Snatch_Balance';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Snatch_Deadlift';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Snatch_Pull';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Snatch_Shrug';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Snatch_from_Blocks';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'Speed_Band_Overhead_Triceps';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Speed_Box_Squat';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Speed_Squats';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Spell_Caster';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Spider_Crawl';

update public.exercises
set equipments = ARRAY['e-z-bar'], equipment_tags = ARRAY['e-z-bar']
where id = 'Spider_Curl';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Spinal_Stretch';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Split_Clean';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Split_Jerk';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Split_Jump';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Split_Snatch';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Split_Squat_with_Dumbbells';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Split_Squats';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Squat_Jerk';

update public.exercises
set equipments = ARRAY['barbell', 'bands'], equipment_tags = ARRAY['barbell', 'bands']
where id = 'Squat_with_Bands';

update public.exercises
set equipments = ARRAY['barbell', 'chains'], equipment_tags = ARRAY['barbell', 'chains']
where id = 'Squat_with_Chains';

update public.exercises
set equipments = ARRAY['barbell', 'plates'], equipment_tags = ARRAY['barbell', 'plates']
where id = 'Squat_with_Plate_Movers';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'Squats_-_With_Bands';

update public.exercises
set equipments = ARRAY['stairmaster'], equipment_tags = ARRAY['stairmaster']
where id = 'Stairmaster';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Standing_Alternating_Dumbbell_Press';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Standing_Barbell_Calf_Raise';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Standing_Barbell_Press_Behind_Neck';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Standing_Bent-Over_One-Arm_Dumbbell_Triceps_Extension';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Standing_Bent-Over_Two-Arm_Dumbbell_Triceps_Extension';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Standing_Biceps_Cable_Curl';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Standing_Biceps_Stretch';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Standing_Bradford_Press';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Standing_Cable_Chest_Press';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Standing_Cable_Lift';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Standing_Cable_Wood_Chop';

update public.exercises
set equipments = ARRAY['calf-machine'], equipment_tags = ARRAY['calf-machine']
where id = 'Standing_Calf_Raises';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Standing_Concentration_Curl';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Standing_Dumbbell_Calf_Raise';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Standing_Dumbbell_Press';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Standing_Dumbbell_Reverse_Curl';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Standing_Dumbbell_Straight-Arm_Front_Delt_Raise_Above_Head';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Standing_Dumbbell_Triceps_Extension';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Standing_Dumbbell_Upright_Row';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Standing_Elevated_Quad_Stretch';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Standing_Front_Barbell_Raise_Over_Head';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Standing_Gastrocnemius_Calf_Stretch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Standing_Hamstring_and_Calf_Stretch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Standing_Hip_Circles';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Standing_Hip_Flexors';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Standing_Inner-Biceps_Curl';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Standing_Lateral_Stretch';

update public.exercises
set equipments = ARRAY['leg-curl'], equipment_tags = ARRAY['leg-curl']
where id = 'Standing_Leg_Curl';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Standing_Long_Jump';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Standing_Low-Pulley_Deltoid_Raise';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Standing_Low-Pulley_One-Arm_Triceps_Extension';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Standing_Military_Press';

update public.exercises
set equipments = ARRAY['plates'], equipment_tags = ARRAY['plates']
where id = 'Standing_Olympic_Plate_Hand_Squeeze';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Standing_One-Arm_Cable_Curl';

update public.exercises
set equipments = ARRAY['dumbbell', 'incline-bench'], equipment_tags = ARRAY['dumbbell', 'incline-bench']
where id = 'Standing_One-Arm_Dumbbell_Curl_Over_Incline_Bench';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Standing_One-Arm_Dumbbell_Triceps_Extension';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Standing_Overhead_Barbell_Triceps_Extension';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Standing_Palm-In_One-Arm_Dumbbell_Press';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Standing_Palms-In_Dumbbell_Press';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Standing_Palms-Up_Barbell_Behind_The_Back_Wrist_Curl';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Standing_Pelvic_Tilt';

update public.exercises
set equipments = ARRAY['cable', 'rope'], equipment_tags = ARRAY['cable', 'rope']
where id = 'Standing_Rope_Crunch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Standing_Soleus_And_Achilles_Stretch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Standing_Toe_Touches';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Standing_Towel_Triceps_Extension';

update public.exercises
set equipments = ARRAY['medicine-ball'], equipment_tags = ARRAY['medicine-ball']
where id = 'Standing_Two-Arm_Overhead_Throw';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Star_Jump';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Step-up_with_Knee_Raise';

update public.exercises
set equipments = ARRAY['stairmaster'], equipment_tags = ARRAY['stairmaster']
where id = 'Step_Mill';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Stiff-Legged_Barbell_Deadlift';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Stiff-Legged_Dumbbell_Deadlift';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Stiff_Leg_Barbell_Good_Morning';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Stomach_Vacuum';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Straight-Arm_Dumbbell_Pullover';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Straight-Arm_Pulldown';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Straight_Bar_Bench_Mid_Rows';

update public.exercises
set equipments = ARRAY['barbell', 'incline-bench'], equipment_tags = ARRAY['barbell', 'incline-bench']
where id = 'Straight_Raises_on_Incline_Bench';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Stride_Jump_Crossover';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Sumo_Deadlift';

update public.exercises
set equipments = ARRAY['barbell', 'bands'], equipment_tags = ARRAY['barbell', 'bands']
where id = 'Sumo_Deadlift_with_Bands';

update public.exercises
set equipments = ARRAY['barbell', 'chains'], equipment_tags = ARRAY['barbell', 'chains']
where id = 'Sumo_Deadlift_with_Chains';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Superman';

update public.exercises
set equipments = ARRAY['medicine-ball'], equipment_tags = ARRAY['medicine-ball']
where id = 'Supine_Chest_Throw';

update public.exercises
set equipments = ARRAY['medicine-ball'], equipment_tags = ARRAY['medicine-ball']
where id = 'Supine_One-Arm_Overhead_Throw';

update public.exercises
set equipments = ARRAY['medicine-ball'], equipment_tags = ARRAY['medicine-ball']
where id = 'Supine_Two-Arm_Overhead_Throw';

update public.exercises
set equipments = ARRAY['suspension-trx'], equipment_tags = ARRAY['suspension-trx']
where id = 'Suspended_Fallout';

update public.exercises
set equipments = ARRAY['suspension-trx'], equipment_tags = ARRAY['suspension-trx']
where id = 'Suspended_Push-Up';

update public.exercises
set equipments = ARRAY['suspension-trx'], equipment_tags = ARRAY['suspension-trx']
where id = 'Suspended_Reverse_Crunch';

update public.exercises
set equipments = ARRAY['suspension-trx'], equipment_tags = ARRAY['suspension-trx']
where id = 'Suspended_Row';

update public.exercises
set equipments = ARRAY['suspension-trx'], equipment_tags = ARRAY['suspension-trx']
where id = 'Suspended_Split_Squat';

update public.exercises
set equipments = ARRAY['plates'], equipment_tags = ARRAY['plates']
where id = 'Svend_Press';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'T-Bar_Row_with_Handle';

update public.exercises
set equipments = ARRAY['dumbbell', 'flat-bench'], equipment_tags = ARRAY['dumbbell', 'flat-bench']
where id = 'Tate_Press';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'The_Straddle';

update public.exercises
set equipments = ARRAY['thigh-abductor'], equipment_tags = ARRAY['thigh-abductor']
where id = 'Thigh_Abductor';

update public.exercises
set equipments = ARRAY['thigh-adductor'], equipment_tags = ARRAY['thigh-adductor']
where id = 'Thigh_Adductor';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Tire_Flip';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Toe_Touchers';

update public.exercises
set equipments = ARRAY['stability-ball'], equipment_tags = ARRAY['stability-ball']
where id = 'Torso_Rotation';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Trail_Running_Walking';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Trap_Bar_Deadlift';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Tricep_Dumbbell_Kickback';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Tricep_Side_Stretch';

update public.exercises
set equipments = ARRAY['cable', 'rope'], equipment_tags = ARRAY['cable', 'rope']
where id = 'Triceps_Overhead_Extension_with_Rope';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Triceps_Pushdown';

update public.exercises
set equipments = ARRAY['cable', 'rope'], equipment_tags = ARRAY['cable', 'rope']
where id = 'Triceps_Pushdown_-_Rope_Attachment';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Triceps_Pushdown_-_V-Bar_Attachment';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Triceps_Stretch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Tuck_Crunch';

update public.exercises
set equipments = ARRAY['dumbbell', 'preacher-bench'], equipment_tags = ARRAY['dumbbell', 'preacher-bench']
where id = 'Two-Arm_Dumbbell_Preacher_Curl';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Two-Arm_Kettlebell_Clean';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Two-Arm_Kettlebell_Jerk';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Two-Arm_Kettlebell_Military_Press';

update public.exercises
set equipments = ARRAY['kettlebells'], equipment_tags = ARRAY['kettlebells']
where id = 'Two-Arm_Kettlebell_Row';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Underhand_Cable_Pulldowns';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Upper_Back-Leg_Grab';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Upper_Back_Stretch';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Upright_Barbell_Row';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Upright_Cable_Row';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'Upright_Row_-_With_Bands';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Upward_Stretch';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'V-Bar_Pulldown';

update public.exercises
set equipments = ARRAY['bodyweight', 'pull-up-bar'], equipment_tags = ARRAY['bodyweight', 'pull-up-bar']
where id = 'V-Bar_Pullup';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Vertical_Swing';

update public.exercises
set equipments = ARRAY['treadmill'], equipment_tags = ARRAY['treadmill']
where id = 'Walking_Treadmill';

update public.exercises
set equipments = ARRAY['stability-ball', 'back-extension'], equipment_tags = ARRAY['stability-ball', 'back-extension']
where id = 'Weighted_Ball_Hyperextension';

update public.exercises
set equipments = ARRAY['stability-ball'], equipment_tags = ARRAY['stability-ball']
where id = 'Weighted_Ball_Side_Bend';

update public.exercises
set equipments = ARRAY['flat-bench', 'dip-station'], equipment_tags = ARRAY['flat-bench', 'dip-station']
where id = 'Weighted_Bench_Dip';

update public.exercises
set equipments = ARRAY['medicine-ball'], equipment_tags = ARRAY['medicine-ball']
where id = 'Weighted_Crunches';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Weighted_Jump_Squat';

update public.exercises
set equipments = ARRAY['pull-up-bar'], equipment_tags = ARRAY['pull-up-bar']
where id = 'Weighted_Pull_Ups';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Weighted_Sissy_Squat';

update public.exercises
set equipments = ARRAY['bands'], equipment_tags = ARRAY['bands']
where id = 'Weighted_Sit-Ups_-_With_Bands';

update public.exercises
set equipments = ARRAY['flat-bench'], equipment_tags = ARRAY['flat-bench']
where id = 'Weighted_Squat';

update public.exercises
set equipments = ARRAY['barbell', 'flat-bench'], equipment_tags = ARRAY['barbell', 'flat-bench']
where id = 'Wide-Grip_Barbell_Bench_Press';

update public.exercises
set equipments = ARRAY['barbell', 'decline-bench'], equipment_tags = ARRAY['barbell', 'decline-bench']
where id = 'Wide-Grip_Decline_Barbell_Bench_Press';

update public.exercises
set equipments = ARRAY['barbell', 'decline-bench'], equipment_tags = ARRAY['barbell', 'decline-bench']
where id = 'Wide-Grip_Decline_Barbell_Pullover';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Wide-Grip_Lat_Pulldown';

update public.exercises
set equipments = ARRAY['cable'], equipment_tags = ARRAY['cable']
where id = 'Wide-Grip_Pulldown_Behind_The_Neck';

update public.exercises
set equipments = ARRAY['bodyweight', 'pull-up-bar'], equipment_tags = ARRAY['bodyweight', 'pull-up-bar']
where id = 'Wide-Grip_Rear_Pull-Up';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Wide-Grip_Standing_Barbell_Curl';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Wide_Stance_Barbell_Squat';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Wide_Stance_Stiff_Legs';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Wind_Sprints';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Windmills';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Worlds_Greatest_Stretch';

update public.exercises
set equipments = ARRAY['bodyweight'], equipment_tags = ARRAY['bodyweight']
where id = 'Wrist_Circles';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Wrist_Roller';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Wrist_Rotations_with_Straight_Bar';

update public.exercises
set equipments = '{}'::text[], equipment_tags = '{}'::text[]
where id = 'Yoke_Walk';

update public.exercises
set equipments = ARRAY['barbell'], equipment_tags = ARRAY['barbell']
where id = 'Zercher_Squats';

update public.exercises
set equipments = ARRAY['dumbbell'], equipment_tags = ARRAY['dumbbell']
where id = 'Zottman_Curl';

update public.exercises
set equipments = ARRAY['dumbbell', 'preacher-bench'], equipment_tags = ARRAY['dumbbell', 'preacher-bench']
where id = 'Zottman_Preacher_Curl';

commit;
