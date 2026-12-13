// Curated snapshot of the canonical plan, not a learner's completion record.
import curriculumV4 from './curriculum-v4-data.json' with {type: 'json'};
import curriculumV4Videos from './curriculum-v4-videos.json' with {type: 'json'};
import curriculumV5 from './curriculum-v5-data.json' with {type: 'json'};
// R-017 pin of roadmap v4. The stage-8 project records keep linking to this commit.
const commit = 'a42be23ebd99a511e8ddcfd6baac5c592cbe0aa4';
const wiki = `https://github.com/hyperdrivebeep/glorious-purpose/blob/${commit}/PROJECT_WIKI`;
// R-031 (DEC-026) pin of curriculum v5: stage membership, order, levels, either-or pairs and new resources.
const canonicalCommit = '363f5b1165b6b02aa11666365c07db9f9040ab1c';
const mit = 'https://ocw.mit.edu/courses/6-100l-introduction-to-cs-and-programming-using-python-fall-2022/';
const ml = 'https://developers.google.com/machine-learning/crash-course/';
const bayes = 'https://allendowney.github.io/ThinkBayes2/';

const mitLessons = [
  [1, 'Introduction to CS and Programming Using Python', '1-version-2', '값·변수·연산을 실행하고 입력을 바꾸기 전에 출력을 예상한다.'],
  [2, 'Strings, Input/Output, and Branching', '2-multi-version-4_1', '조건문으로 측정값 5 이상만 기록한다.'],
  [3, 'Iteration', '3-multi', '반복으로 합·개수를 계산하고 전체/선택 평균을 비교한다.'],
  [4, 'Loops over Strings, Guess-and-Check, and Binary', '4-multi', '반복의 종료와 탐색 범위를 작은 입력으로 확인한다.'],
  [5, 'Floats and Approximation Methods', '5-multi', '부동소수점 오차와 허용 오차를 구분한다.'],
  [6, 'Bisection Search', '6-multi-version-3', '구간과 종료 조건을 설명하고 다른 입력에서 시험한다.'],
  [7, 'Decomposition, Abstraction, and Functions', '7-multi', '선택 규칙과 평균 계산을 함수로 나눈다.'],
  [8, 'Functions as Objects', '8-version-2', '다른 선택 함수를 같은 자료에 적용한다.'],
  [9, 'Lambda Functions, Tuples, and Lists', '9-version-2', '순서·자료 구조와 계산 결과의 관계를 설명한다.'],
  [10, 'Lists and Mutability', '10-version-3_1', '원본 목록을 보존하며 선택된 목록을 만든다.'],
  [11, 'Aliasing and Cloning', '11-version-2', '복사와 공유 참조의 차이를 실제 출력으로 확인한다.'],
  [12, 'List Comprehension, Functions as Objects, Testing, and Debugging', '12-multi-version-4', '빈 목록·경계값·반례 입력으로 선택 함수를 검사한다.'],
  [13, 'Exceptions and Assertions', '13-version-2', '잘못된 입력과 계산할 수 없는 평균을 명시한다.'],
  [14, 'Dictionaries', '14-multi', '원본·선택 규칙·결과를 구분해 저장한다.'],
  [17, 'Python Classes', '17-version-2', 'micrograd 선수: 값과 기울기를 가진 작은 객체를 만든다.'],
  [18, 'More Python Class Methods', '18-multi-version-2', 'micrograd 선수: 메서드를 수정하고 결과를 독립적으로 예상한다.'],
];
const mitResources = mitLessons.map(([number, title, slug, description]) => ({
  id: `mit-${number}`, title: `MIT ${number}. ${title}`, lectureId: String(number),
  url: `${mit}resources/6100l-lecture-${slug}_mp4/`, kind: 'video', description,
}));

// Titles/channels checked through YouTube oEmbed on 2026-11-16; no captions fetched.
const videoGroups = [
  ['3Blue1Brown', [
    ['fNk_zzaMoSs', 'Vectors | Chapter 1, Essence of linear algebra', '벡터를 좌표와 방향 두 방식으로 설명한다.'],
    ['k7RM-ot2NWY', 'Linear combinations, span, and basis vectors | Chapter 2, Essence of linear algebra', '선형 결합·생성·기저를 그림으로 본다. 손계산은 2B단계 손계산 과제에서 한다.'],
    ['kYB8IZa5AuE', 'Linear transformations and matrices | Chapter 3, Essence of linear algebra', '행렬을 변환으로 읽고 입력/출력 shape를 확인한다.'],
    ['LyGKycYT2v0', 'Dot products and duality | Chapter 9, Essence of linear algebra', '내적과 쌍대성을 그림으로 본다. 손계산은 2B단계 손계산 과제에서 한다.'],
    ['WUvTyaaNkzM', 'The essence of calculus', '함수 그래프의 작은 변화와 기울기를 연결한다.'],
    ['YG15m2VwSjA', 'Visualizing the chain rule and product rule | Chapter 4, Essence of calculus', '연쇄법칙과 곱의 법칙을 그림으로 본다. 손계산은 2단계 손계산 과제에서 한다.'],
  ]],
  ['Brady Neal - Causal Inference', [
    ['CfzO4IEMVUk', '1.1 - Intro and Outline of A Brief Introduction to Causal Inference', '동기 도입. 아래 공식 교재 1장 및 강의 목록의 후속 절을 함께 읽는다.'],
    ['q8x9aetyok0', '2.1 - What are Potential Outcomes?', '잠재 결과 표에서 관측하지 못한 값을 구분한다. 교재 2장과 연결한다.'],
    ['Go4EkHN_PcA', '3.1 - Graphical Models (Intro and Outline)', '그래프 단원 도입. 교재 3장에서 chain/fork/collider를 비교한다.'],
    ['dQeRqb0N6gs', '4.7 - Structural Causal Models SCMs', '구조 방정식과 관측/개입을 구분한다. 교재 4장과 함께 본다.'],
    ['z91LnTDyhtI', '5.1 - Randomized Experiments and Identification (Intro and Outline)', '무작위 실험 단원 도입. 교재 5~6장에서 식별 가정을 확인한다.'],
  ]],
  ['Andrej Karpathy', [
    ['VMj-3S1tku0', 'The spelled-out intro to neural networks and backpropagation: building micrograd', '선수 확인 후 스칼라 역전파를 수정한다. 전체 재귀 엔진 구현은 별도 보충이다.'],
    ['PaCmpygFfXo', 'The spelled-out intro to language modeling: building makemore', '작은 bigram의 일부를 수정하고 손실·표본·분할을 설명한다. 전체 GPT 구현은 선택 심화다.'],
  ]],
  ['Google DeepMind', [
    ['2pWv7GOvuf0', 'RL Course by David Silver - Lecture 1: Introduction to Reinforcement Learning', '상태·행동·보상과 관측을 구분한다.'],
    ['lfHX2hHRMVQ', 'RL Course by David Silver - Lecture 2: Markov Decision Process', '작은 전이표와 반환을 손계산한다.'],
    ['Nd1-UUMVfz4', 'RL Course by David Silver - Lecture 3: Planning by Dynamic Programming', '표 기반 환경에서 가치 갱신을 계산한다.'],
    ['PnHCvfgC_ZA', 'RL Course by David Silver - Lecture 4: Model-Free Prediction', '실제 경험으로 예측을 갱신한다.'],
    ['0g4j2k_Ggc4', 'RL Course by David Silver - Lecture 5: Model Free Control', '탐색과 정책 개선을 비교한다.'],
    ['ItMutbeOHtc', 'RL Course by David Silver - Lecture 8: Integrating Learning and Planning', '학습한 전이 모델로 계획하고 실제 경험과 구분한다.'],
    ['sGuiWX07sKw', 'RL Course by David Silver - Lecture 9: Exploration and Exploitation', '무작위·정보 선택·강제 탐색을 같은 예산으로 비교한다.'],
  ]],
  ['MIT OpenCourseWare', [
    ['5ucfHd8FWKw', '0.1 Vectors vs. Scalars', '물리량의 단위·크기·방향을 구분한다.'],
    ['89SjJv30kGU', "4.1 Newton's First and Second Laws", '관측한 운동과 힘에 대한 가정을 분리한다.'],
    ['RBaBEjzMr4E', '7.1 Pushing Pulling and Tension', '힘의 전달을 그린 뒤 공식 역학 자료에서 스프링·진동으로 이어간다.'],
  ]],
];
// Version 2 additions (R-020 gaps). Titles/channels checked through YouTube oEmbed on 2026-11-17; no captions fetched.
const extraVideos = [
  ['fk2r8y5TfNY', 'Miles Cranmer - The Next Great Scientific Theory is Hiding Inside a Neural Network (April 3, 2024)', 'Simons Foundation', '신경망에서 기호 공식을 뽑아내는 흐름과 한계를 본다.'],
  ['w6Pw4MOzMuo', 'ICLR 2021 Keynote - "Geometric Deep Learning: The Erlangen Programme of ML" - M Bronstein', 'Michael Bronstein', '대칭·불변·등변으로 구조를 설계하는 관점을 본다.'],
  ['9vKqVkMQHKk', 'The paradox of the derivative | Chapter 2, Essence of calculus', '3Blue1Brown', '도함수를 "아주 작은 변화의 비율"로 다시 설명한다.'],
  ['S0_qX4VJhMQ', 'Derivative formulas through geometry | Chapter 3, Essence of calculus', '3Blue1Brown', 'x², xⁿ, 곱의 미분을 그림으로 유도해 본다.'],
  ['m2MIpDrF7Es', 'What\'s so special about Euler\'s number e? | Chapter 5, Essence of calculus', '3Blue1Brown', 'eˣ가 자기 자신의 도함수인 이유를 설명한다.'],
  ['kfF40MiS7zA', 'Limits, L\'Hôpital\'s rule, and epsilon delta definitions | Chapter 7, Essence of calculus', '3Blue1Brown', '극한은 직관만 잡고 엄밀 정의는 넘어가도 된다.'],
  ['rfG8ce4nNh0', 'Integration and the fundamental theorem of calculus | Chapter 8, Essence of calculus', '3Blue1Brown', '적분을 넓이·누적으로 읽고 기댓값과 연결한다.'],
  ['3d6DsjIBzJ4', 'Taylor series | Chapter 11, Essence of calculus', '3Blue1Brown', '한 점 근처를 직선·곡선으로 근사하고 경사하강법과 연결한다.'],
  ['Z5myJ8dg_rM', 'Logarithms | Logarithms | Algebra II | Khan Academy', 'Khan Academy', '로그가 곱을 합으로 바꾸는 것을 손계산한다.'],
  ['AXqhWeUEtQU', 'Partial derivatives, introduction', 'Khan Academy', '다른 입력을 고정하고 하나만 움직이는 편미분을 계산한다.'],
  ['tIpKfDc295M', 'Gradient', 'Khan Academy', '편미분을 모은 기울기 벡터를 만들고 고교 "기울기"와 구분한다.'],
  ['XkY2DOUCWMU', 'Matrix multiplication as composition | Chapter 4, Essence of linear algebra', '3Blue1Brown', '행렬곱을 변환의 합성으로 읽고 shape 규칙을 확인한다.'],
  ['Ip3X9LOh2dk', 'The determinant | Chapter 6, Essence of linear algebra', '3Blue1Brown', '행렬식을 넓이 배율로 이해한다(알아만 두기).'],
  ['uQhTuRlWMxw', 'Inverse matrices, column space and null space | Chapter 7, Essence of linear algebra', '3Blue1Brown', '역행렬과 랭크, 되돌릴 수 없는 변환을 구분한다.'],
  ['PFDu9oVAE-g', 'Eigenvectors and eigenvalues | Chapter 14, Essence of linear algebra', '3Blue1Brown', '고유벡터를 방향이 안 바뀌는 벡터로 설명한다.'],
  ['osh80YCg_GM', '16. Projection Matrices and Least Squares', 'MIT OpenCourseWare', '최소제곱을 사영으로 보고 공식 상수 맞추기와 연결한다.'],
  ['vF7eyJ2g3kU', '27. Positive Definite Matrices and Minima', 'MIT OpenCourseWare', '양정부호와 최솟값, 헤시안의 관계를 본다.'],
  ['HZGCoVF3YvM', 'Bayes theorem, the geometry of changing beliefs', '3Blue1Brown', '베이즈 갱신을 넓이 그림으로 본다. 손계산은 2단계 손계산 과제에서 한다.'],
  ['cy8r7WSuT1I', 'Why π is in the normal distribution (beyond integral tricks)', '3Blue1Brown', '정규분포의 모양과 분산의 의미를 정리한다.'],
  ['zeJD6dqJ5lo', 'But what is the Central Limit Theorem?', '3Blue1Brown', '평균의 오차가 1/√n로 줄어드는 이유를 설명한다.'],
  ['pYxNSUDSFH4', 'In Statistics, Probability is not Likelihood.', 'StatQuest with Josh Starmer', '확률과 우도(가능도)를 구분한다.'],
  ['XepXtl9YKwc', 'Maximum Likelihood, clearly explained!!!', 'StatQuest with Josh Starmer', '최대우도로 평균을 추정하고 제곱오차와 연결한다.'],
  ['qtaqvPAeEJY', 'Covariance, Clearly Explained!!!', 'StatQuest with Josh Starmer', '공분산 부호의 뜻을 작은 표로 계산한다.'],
  ['YtebGVx-Fxw', 'Entropy (for data science) Clearly Explained!!!', 'StatQuest with Josh Starmer', '엔트로피를 평균 놀람으로 계산한다.'],
  ['v68zYyaEmEA', 'Solving Wordle using information theory', '3Blue1Brown', '정보량으로 다음 질문(측정)을 고르는 법을 본다.'],
  ['FgakZw6K1QQ', 'StatQuest: Principal Component Analysis (PCA), Step-by-Step', 'StatQuest with Josh Starmer', '선택: 주성분분석을 단계별로 따라간다.'],
  ['gXbThCXjZFM', 'Singular Value Decomposition (SVD): Overview', 'Steve Brunton', '선택: 특이값 분해의 그림을 잡는다.'],
  ['1waHlpKiNyY', 'Train/Dev/Test Sets (C2W1L01)', 'DeepLearningAI', '학습/검증/시험 분리의 목적을 설명한다.'],
  ['SjQyLhQIXSM', 'Bias/Variance (C2W1L02)', 'DeepLearningAI', '학습·검증 오차로 과소/과적합을 진단한다.'],
  ['6g0t3Phly2M', 'Regularization (C2W1L04)', 'DeepLearningAI', 'L2 정규화가 가중치를 줄이는 방식을 본다.'],
  ['D8PJAL-MZv8', 'Dropout Regularization (C2W1L06)', 'DeepLearningAI', '드롭아웃이 학습과 추론에서 다르게 동작하는 이유를 적는다.'],
  ['FDCfw-YqWTE', 'Normalizing Inputs (C2W1L09)', 'DeepLearningAI', '입력 스케일을 맞추면 학습이 쉬워지는 이유를 본다.'],
  ['4qJaSmvhxi8', 'Mini Batch Gradient Descent (C2W2L01)', 'DeepLearningAI', '미니배치 크기와 기울기 잡음의 관계를 정리한다.'],
  ['k8fTYJPd3_I', 'Gradient Descent With Momentum (C2W2L06)', 'DeepLearningAI', '지수이동평균으로 모멘텀을 손계산한다.'],
  ['_e-LFe_igno', 'RMSProp (C2W2L07)', 'DeepLearningAI', '파라미터마다 보폭을 바꾸는 RMSProp을 본다.'],
  ['JXQT_vxqwIs', 'Adam Optimization Algorithm (C2W2L08)', 'DeepLearningAI', 'Adam과 편향 보정을 우리 코드의 직접 구현과 비교한다.'],
  ['QzulmoOg2JE', 'Learning Rate Decay (C2W2L09)', 'DeepLearningAI', '학습률을 줄여 가는 이유와 방법을 본다.'],
  ['LLux1SW--oM', 'Softmax Regression (C2W3L08)', 'DeepLearningAI', '소프트맥스로 여러 클래스 확률을 만든다.'],
  ['6ArSys5qHAU', 'Neural Networks Part 6: Cross Entropy', 'StatQuest with Josh Starmer', '교차 엔트로피가 분류 손실인 이유를 정리한다.'],
  ['0oc49DyA3hU', 'Hypothesis Testing and The Null Hypothesis, Clearly Explained!!!', 'StatQuest with Josh Starmer', '귀무가설과 검정의 논리를 설명한다.'],
  ['vemZtEM63GY', 'p-values: What they are and how to interpret them', 'StatQuest with Josh Starmer', 'p값이 말하는 것과 말하지 않는 것을 구분한다.'],
  ['4jRBRDbJemM', 'ROC and AUC, Clearly Explained!', 'StatQuest with Josh Starmer', 'ROC 곡선과 AUC를 계산하고 낯섦 감지 평가와 연결한다.'],
  ['aircAruvnKk', 'But what is a neural network? | Deep learning chapter 1', '3Blue1Brown', '가중치·편향·뉴런·층을 그림으로 이해한다.'],
  ['IHZwWFHWa-w', 'Gradient descent, how neural networks learn | Deep Learning Chapter 2', '3Blue1Brown', '손실과 경사하강법으로 가중치가 바뀌는 과정을 본다.'],
  ['Ilg3gGewQ5U', 'Backpropagation, intuitively | Deep Learning Chapter 3', '3Blue1Brown', '역전파를 직관으로 이해한다.'],
  ['tIeHLnjs5U8', 'Backpropagation calculus | Deep Learning Chapter 4', '3Blue1Brown', '역전파가 연쇄법칙의 반복임을 그림으로 본다. 손계산은 5B단계 손계산 과제에서 한다.'],
  ['TCH_1BHY58I', 'Building makemore Part 2: MLP', 'Andrej Karpathy', 'MLP, 임베딩, 학습/검증 분리를 코드로 따라 한다.'],
  ['P6sfmUTpUmc', 'Building makemore Part 3: Activations & Gradients, BatchNorm', 'Andrej Karpathy', '활성화·기울기 통계와 배치 정규화로 학습 건강을 진단한다.'],
  ['q8SA3rM6ckI', 'Building makemore Part 4: Becoming a Backprop Ninja', 'Andrej Karpathy', '텐서 단위 역전파를 직접 써 본다.'],
  ['s2coXdufOzE', 'Weight Initialization in a Deep Network (C2W1L11)', 'DeepLearningAI', '초기화 크기가 학습을 좌우하는 이유를 본다.'],
  ['qhXZsFVxGKo', 'Vanishing/Exploding Gradients (C2W1L10)', 'DeepLearningAI', '깊어질수록 기울기가 사라지거나 폭발하는 이유를 본다.'],
  ['tNIpEZLv_eg', 'Normalizing Activations in a Network (C2W3L04)', 'DeepLearningAI', '층 출력을 정규화하는 생각을 배우고 층 정규화와 비교한다.'],
  ['ZILIbUvp5lk', 'C4W2L03 Resnets', 'DeepLearningAI', '잔차 연결 x + F(x)가 깊은 학습을 돕는 이유를 본다.'],
  ['wjZofJX0v4M', 'Transformers, the tech behind LLMs | Deep Learning Chapter 5', '3Blue1Brown', 'Transformer의 전체 흐름(임베딩→Attention→MLP)을 본다.'],
  ['eMlx5fFNoYc', 'Attention in transformers, step-by-step | Deep Learning Chapter 6', '3Blue1Brown', 'Q·K·V Attention과 √d 스케일을 그림으로 본다. 손계산은 5C단계 손계산 과제에서 한다.'],
  ['kCc8FmEb1nY', 'Let\'s build GPT: from scratch, in code, spelled out.', 'Andrej Karpathy', '작은 GPT를 따라 만들며 마스크·잔차·층 정규화를 확인한다.'],
  ['t3YJ5hKiMQ0', 'Building makemore Part 5: Building a WaveNet', 'Andrej Karpathy', '선택: 계층 구조(합성곱 계열) 설계를 본다.'],
  // Version 3: explainer videos for concepts that v2 covered only by reading (checked through oEmbed on 2026-11-18).
  ['5jwXThH6fg4', 'Sigma notation for sums | Sequences, series and induction | Precalculus | Khan Academy', 'Khan Academy', 'Σ 기호를 풀어 쓰고 1부터 5까지의 합을 손으로 계산한다.', ['시그마(Σ)']],
  ['N_ZRcLheNv0', 'Directional derivative', 'Khan Academy', '기울기 벡터와 방향 벡터의 내적이 방향도함수임을 작은 예로 확인한다.', ['방향도함수']],
  ['bohL918kXQk', 'The Jacobian matrix', 'Khan Academy', '여러 입력·여러 출력 함수의 편미분을 행렬로 모은다. 역전파는 이 행렬과 벡터의 곱(VJP)이다.', ['야코비안·VJP']],
  ['9WXVgQFFsDI', 'Convexity 101 [Optimization Bootcamp]', 'Steve Brunton', '볼록 함수에서는 지역 최솟값이 곧 전역 최솟값인 이유를 그림으로 본다.', ['볼록 함수']],
  ['WNuIhXo39_k', 'Vector dot product and vector length | Vectors and spaces | Linear Algebra | Khan Academy', 'Khan Academy', '벡터 길이(L2 노름)를 내적으로 계산한다.', ['노름(길이)']],
  ['e9U0QAFbfLI', 'Cosine Similarity, Clearly Explained!!!', 'StatQuest with Josh Starmer', '두 벡터의 방향이 얼마나 같은지를 코사인으로 계산한다.', ['코사인 유사도']],
  ['Xz0x-8-cgaQ', 'Bootstrapping Main Ideas!!!', 'StatQuest with Josh Starmer', '표본을 다시 뽑아 평균의 흔들림을 재는 부트스트랩을 seed 간 변동과 연결한다.', ['평가의 변동: 시드 간 구간·부트스트랩']],
  ['AkmPv2WEsHw', 'Machine Learning Lecture 16 "Empirical Risk Minimization" -Cornell CS4780 SP17', 'Kilian Weinberger', '손실의 평균을 줄이는 학습이 경험적 위험 최소화임을 정리한다.', ['경험적 위험 최소화']],
  ['AXDByU3D1hA', 'Tuning Process (C2W3L01)', 'DeepLearningAI', '격자 대신 무작위로 하이퍼파라미터를 고르는 이유를 본다.', ['하이퍼파라미터·무작위 탐색']],
  ['cSoK_6Rkbfg', 'Using an Appropriate Scale (C2W3L02)', 'DeepLearningAI', '학습률처럼 범위가 넓은 값은 로그 눈금으로 뽑는다.', ['하이퍼파라미터·무작위 탐색']],
  ['sfk5h0yC67o', 'Training and Testing on Different Distributions (C3W2L04)', 'DeepLearningAI', '학습과 시험의 분포가 다를 때 분할을 어떻게 잡는지 본다.', ['분포 밖(OOD) 탐지, 사후예측 점검, 강건 우도, conformal', '분포 이동·OOD']],
  ['A2Jtqi_oa2Y', 'Troubling Trends in ML Scholarship - Zachary Lipton', 'Institute for Advanced Study', '읽기 자료(Lipton·Steinhardt)의 저자 강연. 절제 없이 이득을 주장하는 문제와 공정한 비교를 정리한다.', ['절제 연구(ablation)', '공정한 비교']],
  ['2sjqTHE0zok', 'Lecture 6: Version Control (git) (2020)', 'Missing Semester', '실험 코드를 git으로 기록하고 되돌리는 법을 배운다.', ['실험 추적·git·pytest·타입 힌트']],
  ['EgpLj86ZHFQ', 'Please Learn How To Write Tests in Python… • Pytest Tutorial', 'Tech With Tim', 'pytest로 작은 함수의 경계값 테스트를 쓴다.', ['실험 추적·git·pytest·타입 힌트']],
  ['RwH2UzC2rIo', 'Python Tutorial: Type Hints - From Basic Annotations to Advanced Generics', 'Corey Schafer', '선택: 타입 힌트로 함수의 입력·출력을 적는다.', ['실험 추적·git·pytest·타입 힌트']],
  ['wG_nF1awSSY', 'What is Automatic Differentiation?', 'Ari Seff', '수치 미분·기호 미분·자동 미분의 차이를 본다. micrograd와 연결한다.', ['수치·기호·자동 미분']],
  ['NkOv_k7r6no', 'Why Non-linear Activation Functions (C1W3L07)', 'DeepLearningAI', '활성화 없이 층을 쌓으면 한 층의 선형 함수와 같아지는 이유를 본다.', ['비선형 없이 쌓으면 선형']],
  ['Ijqkc7OLenI', 'The Universal Approximation Theorem for neural networks', 'Michael Nielsen', '충분히 넓은 신경망이 연속 함수를 근사할 수 있다는 정리의 직관만 잡는다. 학습이 쉽다는 뜻은 아니다.', ['보편 근사 정리']],
  ['APOPm01BVrk', 'Python Tutorial: VENV (Windows) - How to Use Virtual Environments with the Built-In venv Module', 'Corey Schafer', 'Windows에서 venv 가상환경을 만들고 켜고 끈다.', ['가상환경·uv·PyTorch CUDA 설치']],
  ['AMdG7IjgSPM', 'Python Tutorial: UV - A Faster, All-in-One Package Manager to Replace Pip and Venv', 'Corey Schafer', '선택: uv로 같은 일을 더 빠르게 한다.', ['가상환경·uv·PyTorch CUDA 설치']],
  ['GB9ByFAIAH4', 'Complete Python NumPy Tutorial (Creating Arrays, Indexing, Math, Statistics, Reshaping)', 'Keith Galli', '배열 만들기·인덱싱·shape 바꾸기를 따라 실행한다. 복사와 뷰의 차이를 확인한다.', ['NumPy 배열·인덱싱·벡터화·브로드캐스팅·복사 vs 뷰']],
  ['oG1t3qlzq14', 'Numpy Array Broadcasting In Python Explained', 'mCoding', '브로드캐스팅 규칙을 배우고 shape 결과를 먼저 예상한다.', ['브로드캐스팅']],
  ['pkVwUVEHmfI', 'Einsum Is All You Need: NumPy, PyTorch and TensorFlow', 'Aladdin Persson', 'einsum 표기로 행렬곱·배치 곱(bmm)을 다시 쓴다. assert로 shape를 점검한다.', ['shape 점검: assert, einops, jaxtyping, einsum, bmm']],
  ['M0fX15_-xrY', 'The Fundamentals of Autograd', 'PyTorch Foundation', 'PyTorch 공식 영상. requires_grad·backward·.grad가 그래프를 따라 움직이는 모습을 본다.', ['자동 미분: requires_grad, backward, .grad, `torch.autograd.grad`']],
  ['DbeIqrwb_dE', 'PyTorch Tutorial 03 - Gradient Calculation With Autograd', 'Patrick Loeber', 'detach·no_grad·기울기 누적과 zero_grad를 실행해 본다.', ['detach·no_grad·리프 텐서']],
  ['OSqIP-mOWOI', 'Building Models with PyTorch', 'PyTorch Foundation', 'PyTorch 공식 영상. nn.Module·Linear·Parameter와 module(x)가 forward를 부르는 흐름을 본다.', ['nn.Module·Linear·Parameter·state_dict', 'module(x) vs module.forward(x)']],
  ['PXOzkkB5eH0', 'PyTorch Tutorial 09 - Dataset and DataLoader - Batch Training', 'Patrick Loeber', 'Dataset·DataLoader로 배치를 만들고 에포크와 스텝의 차이를 센다.', ['Dataset·DataLoader·에포크 vs 스텝']],
  ['1SZocGaCAr8', 'Pytorch Quick Tip: Reproducible Results and Deterministic Behavior', 'Aladdin Persson', '시드를 고정하는 코드와 그래도 남는 비결정성을 확인한다.', ['시드와 재현성']],
  ['9L9jEOwRrCg', 'PyTorch Tutorial 17 - Saving and Loading Models', 'Patrick Loeber', 'state_dict와 체크포인트를 저장하고 다시 불러온다.', ['체크포인트 저장·불러오기']],
  ['Dicw8GDuEc8', 'Five Ways To Increase Your Model Performance Using PyTorch Profiler', 'PyTorch Foundation', 'PyTorch 공식 영상. 프로파일러로 느린 곳을 찾는다.', ['GPU 비동기·수치 정밀도·프로파일링']],
  ['87GhCIQudEA', 'Mixed Precision Training - Explained', 'DataMListic', '혼합 정밀도(FP16·BF16)가 무엇을 얻고 잃는지 본다.', ['GPU 비동기·수치 정밀도·프로파일링']],
  ['f1JRFu7X-c8', 'Lecture 7: Troubleshooting Deep Neural Networks (Full Stack Deep Learning - Spring 2021)', 'The Full Stack', '손실이 안 줄 때의 순서(단순하게 시작→한 배치 외우기→하나씩 바꾸기)를 Karpathy 레시피와 같이 본다.', ['Karpathy 레시피', '손실이 안 줄 때 사다리', '우리 코드에서 "작은 배치 외우기"']],
  ['MKu09syGgEk', 'TabPFN: Deep Learning for Tabular Data is Here! (Prof. Frank Hutter explains)', 'Super Data Science: ML & AI Podcast with Jon Krohn', 'PFN을 만든 연구자의 설명. 학습용 세계를 뽑는 방식이 곧 사전이라는 점을 듣는다.', ['학습 분포 = 사전']],
  ['q-4lo5luKgc', 'Marta Garnelo - Meta-Learning and Neural Processes', 'JumpTrading ELLIS UCL CSML Seminar Series', 'Neural Process 저자 강연. 메타학습에서 GP→NP→ANP로 이어지는 흐름을 본다.', ['메타학습·상각 추론·PFN·맥락 내 학습', '가우스 과정 → NP → ANP → CNP·TNP·Set Transformer']],
  ['zjkBMFhNj_g', '[1hr Talk] Intro to Large Language Models', 'Andrej Karpathy', '학습(가중치 변경)과 추론(가중치 고정)의 차이, 토큰화·사전학습·RLHF의 큰 그림을 본다.', ['학습은 가중치를 바꾸고 추론은 안 바꿈', '알아만 두기: GNN, MoE, 확산 모델, NAS, 토큰화·사전학습·RLHF, 스케일링 법칙']],
  ['5eqRuVp65eY', 'AI can\'t cross this line and we don\'t know why.', 'Welch Labs', '알아만 두기. 스케일링 법칙 곡선이 무엇을 말하고 무엇을 말하지 않는지 본다.', ['스케일링 법칙']],
  ['P_xeshTnPZg', 'Perceiver: General Perception with Iterative Attention (Google DeepMind Research Paper Explained)', 'Yannic Kilcher', '학습되는 잠재 토큰(latent array)이 입력을 읽는 구조를 본다. 우리 모델의 학습되는 사전 토큰과 비교한다.', ['학습되는 사전 토큰']],
  ['uF53xsT7mjc', 'Theoretical Foundations of Graph Neural Networks', 'Petar Veličković', '순열 불변·등변과 Deep Sets, 그래프 신경망을 한 틀로 본다.', ['순열 불변·Deep Sets']],
  ['9zKuYvjFFS8', 'Variational Autoencoders', 'Arxiv Insights', '선택. VAE·ELBO·재매개변수화를 그림으로 본다.', ['VAE·ELBO·재매개변수화']],
  ['sOPDGQjFcuM', 'A Visual Guide to Mixture of Experts (MoE) in LLMs', 'Maarten Grootendorst', '알아만 두기. MoE의 라우팅을 그림으로 본다.', ['알아만 두기: GNN, MoE, 확산 모델, NAS, 토큰화·사전학습·RLHF, 스케일링 법칙']],
  ['iv-5mZ_9CPY', 'But how do AI images and videos actually work? | Guest video by Welch Labs', '3Blue1Brown', '알아만 두기. 확산 모델이 잡음을 지우며 이미지를 만드는 원리를 본다.', ['알아만 두기: GNN, MoE, 확산 모델, NAS, 토큰화·사전학습·RLHF, 스케일링 법칙']],
  ['veYq6EWZyVc', 'MIT 6.S191: Uncertainty in Deep Learning', 'Alexander Amini', '5D 첫 영상. 우연적/인식적 불확실성, 앙상블, 평균+분산 출력을 강의로 먼저 본다.', ['우연적 vs 인식적 불확실성', '딥 앙상블·적정 점수 규칙']],
  ['mHonq7Gjjqg', 'L13.7 Derivation of the Law of Total Variance', 'MIT OpenCourseWare', 'MIT 확률 강의. 전분산 법칙을 유도하고 앙상블 분산 분해에 쓴다.', ['전분산 법칙']],
  ['lEcQtnflYDc', 'Understanding Probabilistic Neural Networks: The Gaussian Output Layer (Theory and Implementation)', 'Dr. Data Science', '평균과 로그분산을 내는 출력층과 가우스 NLL을 구현한다. 분산이 커지며 손실을 낮추는 함정을 확인한다.', ['가우스 NLL의 함정', '평균+로그분산 출력층']],
  ['AunotauS5yI', 'Probability Calibration : Data Science Concepts', 'ritvikmath', '예측 확률이 실제 빈도와 맞는지(보정)를 보정 그래프로 확인한다.', ['보정·포함률과 폭', '평가 지표·적정 점수·보정']],
  ['1nydD0QSnXk', 'SL - 11 Advanced Risk Minimization - 13 Proper Scoring Rules', 'Statistical Learning and Data Science', '로그 점수·Brier 점수가 왜 적정 점수 규칙인지 본다.', ['딥 앙상블·적정 점수 규칙', '평가 지표·적정 점수·보정']],
  ['nql000Lu_iE', 'A Tutorial on Conformal Prediction', 'Anastasios Nikolas Angelopoulos', '읽기 자료 저자의 강의. conformal 구간의 포함 보장과 그 전제를 본다.', ['보정·포함률과 폭', '분포 밖(OOD) 탐지, 사후예측 점검, 강건 우도, conformal']],
  ['xgfexqYxrDU', 'Bayesian Maximum Aposteriori Estimation (MAP): Extending Maximum Likelihood Estimation', 'Steve Brunton', '사전·사후와 MAP 추정을 최대우도와 비교한다.', ['사전·사후·MAP']],
  ['R9NQY2Hyl14', '26 - Prior and posterior predictive distributions - an introduction', 'Ox educ', '사후예측분포(사후로 다음 관측을 예측)를 짧게 정리한다.', ['사후예측분포']],
  ['T-kMpA4z-7k', 'Introducing Bayes factors and marginal likelihoods', 'Ben Lambert', '증거(주변우도)와 베이즈 요인으로 두 모델을 비교한다.', ['증거·베이즈 요인·오캄 인수']],
  ['McEN54l3EPU', 'Time Series Model Selection (AIC & BIC) : Time Series Talk', 'ritvikmath', 'AIC·BIC가 적합도와 복잡도 벌점을 어떻게 더하는지 본다.', ['BIC·AIC']],
  ['zwmi8VksxrQ', 'UC Irvine CEE-290: Topic 6 (Model averaging)', 'Jasper Vrugt', '여러 모델의 예측을 가중 평균하는 BMA를 짧게 본다.', ['베이즈 모델 평균(BMA)']],
  ['0KPsTDyf9DY', 'Model misspecification explained in 3 minutes', 'StatLect official YouTube channel', '후보 모델이 모두 틀렸을 때(오지정) 추정이 무엇을 뜻하는지 본다.', ['후보 중 정답이 없을 때(오지정 모델)']],
  ['_5is1F9tKTk', 'Ruth Baker: What Is Parameter Identifiability, Why Do We Need Identifiable...(October 16, 2025)', 'Simons Foundation', '데이터가 매개변수를 하나로 정할 수 없을 때(식별 불가)를 사례로 본다.', ['식별 가능성']],
  ['HA-VHNVbvwQ', 'Gaussian Processes : Data Science Concepts', 'ritvikmath', '가우스 과정을 함수 위의 분포로 이해하고 데이터에서 멀수록 분산이 커지는 것을 본다.', ['가우스 과정']],
  ['wm1YSf45KVM', 'Design Better Experiments with Expected Information Gain', 'Learning Bayesian Statistics', '기대 정보 이득으로 다음 측정을 고르는 생각을 짧게 본다.', ['능동 학습·Box-Hill 판별 실험']],
  ['pgS0-xK6tIs', 'Tom Rainforth - Modern Bayesian Experimental Design | ML in PL 2024', 'ML in PL', '읽기 자료(Rainforth) 저자의 강연. 현대 베이즈 실험설계와 능동 학습을 본다.', ['능동 학습·Box-Hill 판별 실험']],
  ['zzXyPGEtseI', 'Is human data enough? | David Silver', 'Google DeepMind', 'Era of Experience 저자의 대담. 사람 데이터만으로 부족하다는 주장을 듣고 입장문과 구조 명세를 구분한다.', ['Era of Experience']],
];
// Version 5 additions: channels from the canonical appendix (oEmbed checked there on 2026-12-12); titles are the original YouTube titles.
const addedVideos = Object.values(curriculumV5.resources).filter(item => item.kind === 'video');
export const VIDEO_METADATA = Object.fromEntries([
  ...videoGroups.flatMap(([channel, rows]) => rows.map(([youtubeId, title]) => [`yt_${youtubeId}`, {youtubeId, title, channel}])),
  ...extraVideos.map(([youtubeId, title, channel]) => [`yt_${youtubeId}`, {youtubeId, title, channel}]),
  ...addedVideos.map(({youtubeId, title, channel}) => [`yt_${youtubeId}`, {youtubeId, title, channel}]),
]);
const videos = channel => videoGroups.find(([name]) => name === channel)[1].map(([id, title, description]) => ({
  id: `video-${id}`, lectureId: `yt_${id}`, title, url: `https://www.youtube.com/watch?v=${id}`, kind: 'video', description,
}));
const reading = (id, title, url, description) => ({id, title, url, kind: 'reading', description});
const accessRestricted = resource => ({
  ...resource, unavailable: '공개 주소에서 404가 확인되었습니다. 원래 자료는 로컬 사본 또는 저장소 권한으로 확인하세요.',
});
const extra = id => {
  const [, title, , description, concepts] = extraVideos.find(row => row[0] === id);
  return {id: `video-${id}`, lectureId: `yt_${id}`, title, url: `https://www.youtube.com/watch?v=${id}`, kind: 'video', description, ...(concepts && {concepts})};
};
const stanford = {
  title: 'Stanford CS229 — Building LLMs (Yann Dubois)', url: 'https://www.youtube.com/watch?v=9vM4p9NN0Ts', kind: 'video',
};

// The 227 resources of roadmap v4. Version 5 regroups them; ids, URLs and lecture ids never change.
const legacyResources = [
  ...mitResources,
  ...videoGroups.flatMap(([channel]) => videos(channel)),
  ...extraVideos.map(([id]) => extra(id)),
  {id: 'mit-finger-exercises', title: 'MIT Finger Exercises', url: `${mit}pages/finger-exercises/`, kind: 'exercise', description: '본 강의 번호에 해당하는 연습을 풀고 원래 답·도움·수정 이유를 남긴다.'},
  {...stanford, id: 'stanford-orientation', start: 0, end: 480, description: '선택 오리엔테이션 최대 8분. 현재 URL 접근 미확인으로 외부 링크만 제공. 어려우면 생략하고 MIT 1부터 시작한다.'},
  ...['Probability', 'Bayes’s Theorem', 'Distributions', 'Estimating Proportions'].map((title, i) =>
    reading(`bayes-${i + 1}`, `Think Bayes ${i + 1}. ${title}`, `${bayes}chap0${i + 1}.html`, '외부 교재. 작은 수로 계산한 뒤 코드로 확인하고 가정과 선택 규칙을 적는다.')),
  reading('d2l-multivariable', 'd2l 22.4 — Multivariable Calculus', 'https://d2l.ai/chapter_appendix-mathematics-for-deep-learning/multivariable-calculus.html', '외부 교재. 기울기·야코비안·헤시안의 정의를 작은 예로 확인한다.'),
  reading('d2l-information-theory', 'd2l 22.11 — Information Theory', 'https://d2l.ai/chapter_appendix-mathematics-for-deep-learning/information-theory.html', '외부 교재. 엔트로피·교차 엔트로피·KL을 같은 예로 계산한다.'),
  reading('mml-book', 'Mathematics for Machine Learning (교재)', 'https://mml-book.github.io/', '외부 교재. 막히는 개념의 장(선형대수 2–4장, 미적분 5장, 확률 6장)만 찾아 읽는다.'),
  reading('ml-regression', 'MLCC — Linear regression', `${ml}linear-regression`, '외부 Google 학습 모듈. 회귀와 가중치·절편을 읽는다.'),
  reading('ml-loss', 'MLCC — Loss', `${ml}linear-regression/loss`, '외부 모듈. 같은 예측의 손실을 직접 계산한다.'),
  reading('ml-gradient', 'MLCC — Gradient descent', `${ml}linear-regression/gradient-descent`, '외부 모듈. 작은 선형 모델의 가중치를 한 번 갱신한다.'),
  reading('ml-overfitting', 'MLCC — Datasets, generalization, and overfitting', `${ml}overfitting`, '외부 모듈. 분할·과적합을 배우고 세계/시점 단위 holdout과 연결한다.'),
  reading('kapoor-leakage', 'Kapoor·Narayanan — Leakage and the reproducibility crisis', 'https://arxiv.org/abs/2207.07048', '외부 논문. 누설 유형표를 읽고 우리 실험의 세계 단위 분리와 비교한다.'),
  reading('lipton-ablation', 'Lipton·Steinhardt — Troubling Trends in ML Scholarship', 'https://arxiv.org/abs/1807.03341', '외부 논문. 성능 향상의 원인을 부품이 아닌 튜닝에서 찾는 사례를 읽는다.'),
  reading('d2l-distribution-shift', 'd2l 4.7 — Environment and Distribution Shift', 'https://d2l.ai/chapter_linear-classification/environment-and-distribution-shift.html', '외부 교재. 공변량·레이블·개념 이동을 구분한다.'),
  reading('tuning-playbook', 'Google Deep Learning Tuning Playbook', 'https://github.com/google-research/tuning_playbook', '외부 가이드. 하이퍼파라미터를 바꾸는 순서와 공정한 비교 절차를 읽는다.'),
  reading('causal-text', 'Brady Neal — Introduction to Causal Inference, chapters 1–6', 'https://www.bradyneal.com/Introduction_to_Causal_Inference-Dec17_2020-Neal.pdf', '외부 교재. 도입 클립만으로 단원을 마치지 않는다. 잠재 결과→그래프→SCM→무작위 실험 순서로 읽는다.'),
  reading('causal-course', 'Brady Neal — 공식 강의·슬라이드 목록', 'https://www.bradyneal.com/causal-inference-course', '각 도입 다음의 후속 절을 이 목록에서 선택한다.'),
  reading('bayes-decision', 'Think Bayes 9. Decision Analysis', `${bayes}chap09.html`, '외부 교재. 기대 효용과 정보의 가치를 계산한다.'),
  reading('pytorch-tensors', 'PyTorch — Tensors', 'https://docs.pytorch.org/tutorials/beginner/basics/tensorqs_tutorial.html', '선수 연결 4시간. 2×3과 3×2 행렬곱의 shape와 원소를 설명한다.'),
  {...stanford, id: 'stanford-evaluation', start: 1148, end: 2441, description: '정본의 자막 확인 기록: 평가 시작 19:08. 설명란 16:00과 다름. 현재 링크 접근 미확인; 전체 시청 검증 아님.'},
  {...stanford, id: 'stanford-post-training', start: 3594, description: '정본 기록: 59:54 post-training, 1:02:24 SFT, 1:10:05/1:12:28 SFT 한계·RLHF. 시청 가능할 때 해당 절을 선택한다.'},
  reading('mit-recursion', 'MIT 15–16 — 선택 보충: recursion', `${mit}video_galleries/lecture-videos/`, '재귀 그래프 순회를 직접 구현할 때만 15~16강을 별도 보충한다.'),
  reading('python-venv', 'Python Tutorial 12 — Virtual Environments and Packages', 'https://docs.python.org/3/tutorial/venv.html', '공식 문서. 프로젝트별 가상환경을 만든다.'),
  reading('pytorch-install', 'PyTorch — Get Started (설치 선택기)', 'https://pytorch.org/get-started/locally/', '공식 문서. GPU용(CUDA) 빌드를 고르고 torch.cuda.is_available()을 확인한다.'),
  reading('numpy-basics', 'NumPy — the absolute basics for beginners', 'https://numpy.org/doc/stable/user/absolute_beginners.html', '공식 문서. 배열·shape·인덱싱·벡터화를 실행해 본다.'),
  reading('pytorch-broadcasting', 'PyTorch — Broadcasting semantics', 'https://docs.pytorch.org/docs/stable/notes/broadcasting.html', '공식 문서. (B,N,1)+(B,N)이 어떤 shape이 되는지 예측하고 확인한다.'),
  reading('einops-basics', 'einops — basics', 'https://einops.rocks/1-einops-basics/', '외부 문서. reshape·transpose를 축 이름으로 다시 쓴다.'),
  reading('pytorch-autograd', 'PyTorch — Automatic Differentiation', 'https://docs.pytorch.org/tutorials/beginner/basics/autogradqs_tutorial.html', '공식 문서. backward·.grad·no_grad를 실행한다.'),
  reading('pytorch-model', 'PyTorch — Build the Neural Network', 'https://docs.pytorch.org/tutorials/beginner/basics/buildmodel_tutorial.html', '공식 문서. nn.Module 안에서 가중치가 어디 있는지 확인하고 파라미터 수를 센다.'),
  reading('pytorch-data', 'PyTorch — Datasets & DataLoaders', 'https://docs.pytorch.org/tutorials/beginner/basics/data_tutorial.html', '공식 문서. 배치를 만들고 shape를 찍는다.'),
  reading('pytorch-optimization', 'PyTorch — Optimizing Model Parameters', 'https://docs.pytorch.org/tutorials/beginner/basics/optimization_tutorial.html', '공식 문서. 순전파→손실→역전파→갱신 다섯 줄을 쓴다.'),
  reading('pytorch-save', 'PyTorch — Save and Load the Model', 'https://docs.pytorch.org/tutorials/beginner/basics/saveloadrun_tutorial.html', '공식 문서. state_dict를 저장하고 다시 불러온다.'),
  reading('pytorch-reproducibility', 'PyTorch — Reproducibility', 'https://docs.pytorch.org/docs/stable/notes/randomness.html', '공식 문서. 시드가 무엇을 고정하고 무엇은 못 하는지 적는다.'),
  reading('d2l-mlp', 'd2l 5.1 — Multilayer Perceptrons', 'https://d2l.ai/chapter_multilayer-perceptrons/mlp.html', '외부 교재. 비선형 없이 층을 쌓으면 한 층과 같아지는 이유를 확인한다.'),
  reading('karpathy-recipe', 'Karpathy — A Recipe for Training Neural Networks', 'https://karpathy.github.io/2019/04/25/recipe/', '외부 글. 시드 고정→초기 손실 확인→한 배치 외우기 순서를 체크리스트로 만든다.'),
  reading('d2l-inductive-bias', 'd2l 7.1 — From Fully Connected Layers to Convolutions', 'https://d2l.ai/chapter_convolutional-neural-networks/why-conv.html', '외부 교재. 귀납 편향과 불변·등변을 구분한다.'),
  reading('deep-sets', 'Zaheer 외 — Deep Sets', 'https://arxiv.org/abs/1703.06114', '외부 논문. 순서 없는 집합을 읽는 함수의 꼴을 이해한다.'),
  reading('d2l-attention', 'd2l 11.1 — Queries, Keys, and Values', 'https://d2l.ai/chapter_attention-mechanisms-and-transformers/queries-keys-values.html', '외부 교재. Attention을 부드러운 사전 조회로 이해한다.'),
  reading('d2l-transformer', 'd2l 11.7 — The Transformer Architecture', 'https://d2l.ai/chapter_attention-mechanisms-and-transformers/transformer.html', '외부 교재. 블록의 네 부품(Attention·MLP·잔차·층 정규화)을 그린다.'),
  reading('pre-post-ln', 'Xiong 외 — On Layer Normalization in the Transformer Architecture', 'https://arxiv.org/abs/2002.04745', '외부 논문. 층 정규화 위치와 워밍업의 관계를 읽는다.'),
  reading('neural-processes', 'Garnelo 외 — Neural Processes', 'https://arxiv.org/abs/1807.01622', '외부 논문. 측정 묶음을 받아 함수 분포를 내는 모델을 이해한다.'),
  reading('attentive-np', 'Kim 외 — Attentive Neural Processes', 'https://arxiv.org/abs/1901.05761', '외부 논문. 평균 병목을 Attention으로 푼 이유를 우리 기록과 비교한다.'),
  reading('pfn', 'Müller 외 — Transformers Can Do Bayesian Inference (PFN)', 'https://arxiv.org/abs/2112.10510', '외부 논문. 학습용 세계를 뽑는 방식이 곧 사전이라는 점을 읽는다.'),
  reading('weng-meta-learning', 'Lilian Weng — Meta-Learning: Learning to Learn Fast', 'https://lilianweng.github.io/posts/2018-11-30-meta-learning/', '외부 글. 시험 때 가중치는 고정이고 맥락만 바뀌는 학습을 정리한다.'),
  reading('weng-vae', 'Lilian Weng — From Autoencoder to Beta-VAE', 'https://lilianweng.github.io/posts/2018-08-12-vae/', '선택. 잠재 변수와 ELBO를 알아만 둔다.'),
  reading('scaling-kaplan', 'Kaplan 외 — Scaling Laws for Neural Language Models', 'https://arxiv.org/abs/2001.08361', '알아만 두기. 언어 모델의 결과이며 우리 규모에 숫자로 옮기지 않는다.'),
  reading('scaling-chinchilla', 'Hoffmann 외 — Training Compute-Optimal LLMs (Chinchilla)', 'https://arxiv.org/abs/2203.15556', '알아만 두기. Kaplan과 무엇이 다른지만 적는다.'),
  reading('kendall-gal', 'Kendall·Gal — What Uncertainties Do We Need?', 'https://arxiv.org/abs/1703.04977', '외부 논문. 줄지 않는 잡음과 데이터로 줄어드는 무지를 구분한다.'),
  reading('deep-ensembles', 'Lakshminarayanan 외 — Deep Ensembles', 'https://arxiv.org/abs/1612.01474', '외부 논문. 평균·분산을 내는 앙상블과 적정 점수 규칙을 읽는다.'),
  reading('beta-nll', 'Seitzer 외 — On the Pitfalls of Heteroscedastic Uncertainty Estimation', 'https://arxiv.org/abs/2203.09168', '외부 논문. 가우스 NLL의 함정을 읽고 EXP-063 결과와 비교한다.'),
  reading('calibration', 'Guo 외 — On Calibration of Modern Neural Networks', 'https://arxiv.org/abs/1706.04599', '외부 논문. 보정과 온도 스케일링을 읽는다.'),
  reading('conformal', 'Angelopoulos·Bates — A Gentle Introduction to Conformal Prediction', 'https://arxiv.org/abs/2107.07511', '외부 논문. 분포 가정 없는 포함 보장과 그 전제(교환 가능성)를 적는다.'),
  reading('distill-gp', 'Distill — A Visual Exploration of Gaussian Processes', 'https://distill.pub/2019/visual-exploration-gaussian-processes/', '외부 글. 데이터에서 멀수록 분산이 커지는 모습을 확인한다.'),
  reading('gpml-2', 'Rasmussen·Williams — GPML 2장 Regression', 'https://gaussianprocess.org/gpml/chapters/RW2.pdf', '외부 교재. 예측 평균·분산 공식을 작은 예로 계산한다.'),
  reading('mackay-28', 'MacKay — ITILA 28장 Model Comparison and Occam\'s Razor', 'https://www.inference.org.uk/mackay/itprnn/ps/343.355.pdf', '외부 교재. 유연한 모델이 증거에서 불리한 이유(오캄 인수)를 읽는다.'),
  reading('hoeting-bma', 'Hoeting 외 — Bayesian Model Averaging: A Tutorial', 'https://www.stat.colostate.edu/~jah/papers/statsci.pdf', '외부 논문. BIC 가중치와 모델 간 분산을 읽는다.'),
  reading('modern-bed', 'Rainforth 외 — Modern Bayesian Experimental Design', 'https://arxiv.org/abs/2302.14545', '외부 논문. 기대 정보 이득으로 다음 실험을 고르는 틀을 읽는다.'),
  reading('silver-course', 'David Silver — 강의 슬라이드와 Easy21', 'https://www.davidsilver.uk/teaching/', '외부 공식 자료. 필요한 강의 절과 표 기반 실습을 연결한다.'),
  reading('sutton-barto', 'Sutton·Barto — Reinforcement Learning: An Introduction (2판)', 'https://web.stanford.edu/class/psych209/Readings/SuttonBartoIPRLBook2ndEd.pdf', '외부 교재(강의용 사본). Silver 강의와 같은 개념을 필요한 장만 찾아 읽는다.'),
  reading('era-of-experience', 'Silver·Sutton — Welcome to the Era of Experience', 'https://storage.googleapis.com/deepmind-media/Era-of-Experience%20/The%20Era%20of%20Experience%20Paper.pdf', '외부 글. 프로젝트의 방향을 준 입장문이며 구조 명세가 아님을 구분한다.'),
  reading('bitter-lesson', 'Sutton — The Bitter Lesson (PDF 사본)', 'https://www.cs.utexas.edu/~eunsol/courses/data/bitter_lesson.pdf', '외부 글. 원문 사이트는 https 인증서 오류라 사본을 연결했다. 대칭을 넣을지 말지의 쟁점을 적는다.'),
  reading('mechanics-oscillation', 'MIT 8.01SC — Chapter 23: Simple Harmonic Motion', 'https://ocw.mit.edu/courses/8-01sc-classical-mechanics-fall-2016/mit8_01scs22_chapter23.pdf', '외부 교재. 질량-스프링의 힘·진동수·단위를 확인한다.'),
  reading('ai-feynman', 'AI Feynman — 방법 부분', 'https://arxiv.org/abs/1905.11481', '외부 저자 논문. 차원 분석·변수 변환·기호 회귀의 가정을 읽는다. 원문 PMC는 접근 확인 중 브라우저 검사를 반환했다.'),
  reading('pysr', 'Cranmer — PySR: Interpretable Machine Learning for Science', 'https://arxiv.org/abs/2305.01582', '외부 논문. 공식 모양 탐색과 복잡도 벌점을 읽는다.'),
  accessRestricted(reading('discovery-limits', '데이터 한계와 발견 연구 노트', `${wiki}/10_RESEARCH/DATA_AND_DISCOVERY_LIMITS.md`, '공개 URL은 404. 제공된 glorious-purpose-reference/PROJECT_WIKI/10_RESEARCH의 로컬 사본 또는 저장소 접근 권한이 필요하다. 연구 주장·관측·한계를 분리한다.')),
  ...['054', '055', '056'].flatMap(number => ['PLAN', 'RESULT'].map(type =>
    accessRestricted(reading(`exp-${number}-${type.toLowerCase()}`, `EXP-${number} ${type}`, `${wiki}/30_EXPERIMENTS/EXP-${number}/${type}.md`, `공개 URL은 404. 로컬 glorious-purpose-reference/PROJECT_WIKI/30_EXPERIMENTS/EXP-${number}/${type}.md 또는 저장소 접근 권한이 필요하다. 계획/결과와 교육용 재구성/재현을 구분한다.`)))),
];
// The canonical exercise text names videos by resource id; learners see the video title instead.
const withVideoTitles = text => text.replace(/\bvideo-[\w-]{11}\b/g, id => {
  const video = legacyResources.find(resource => resource.id === id);
  if (!video) throw new Error(`curriculum-v5-data.json names unknown video ${id}`);
  return `「${video.title}」`;
});
// New in version 5 and counted apart from the 227. The four hand-calculation exercises are in-app tasks without a URL.
const addedResources = Object.entries(curriculumV5.resources).map(([id, {kind, youtubeId, channel, ...item}]) => ({
  id, ...item, kind, addedIn: 5,
  ...(kind === 'exercise' && {description: withVideoTitles(item.description)}),
  ...(kind === 'video' && {lectureId: `yt_${youtubeId}`, url: `https://www.youtube.com/watch?v=${youtubeId}`}),
}));
const catalog = new Map([...legacyResources, ...addedResources].map(resource => [resource.id, resource]));
const stageNotes = {
  'learning-phase-0': {
    parallel: true,
    addedIn: 5,
    goal: '1단계 Python과 나란히, 주 10–12시간 안의 1.5–2시간으로 LLM·신경망·미적분·선형대수·Transformer·확률·정보의 전체 그림을 위에서 아래로 먼저 본다. 첫 행동은 여전히 MIT 1강이고, 이 단계는 "큰 그림: 다음 영상" 줄로 따로 안내한다.',
    exercise: '영상마다 보기 전 한 줄 예상, 본 뒤 내 말로 3줄 요약과 남은 질문 1개를 Duvi 질문으로 남긴다.',
    check: '벡터·행렬=변환, 도함수·연쇄법칙, 베이즈 갱신, 경사하강·역전파, 어텐션, 교차 엔트로피를 그림으로 설명한다. 손계산은 각 단계의 손계산 과제에서 한다. 시청은 숙달이 아니다.',
  },
  'learning-phase-1': {
    goal: '첫 본강의는 MIT 1 → 2 → 3. 이후 14강까지 순서대로 배우며 자료가 선택되는 과정을 코드로 설명한다.',
    exercise: '첫 2주: 모의 측정값 [1..10]의 전체 평균 5.5와 5 이상만 보관한 평균 7.5를 계산한다. 선택 규칙을 바꾸고 +2 센서 오프셋과 비교한다. 3~5주는 함수·목록·딕셔너리로 원본과 결과를 분리한다.',
    check: '새 목록에서 조건/반복/함수를 도움 없이 작성하고, 선택된 값만으로 원래 평균을 확정할 수 없는 이유를 설명한다. 실패하면 2주 단위로 보충. 시청률이나 AI 칭찬은 통과가 아니다.',
  },
  'learning-phase-2': {
    goal: 'Python 독립 수행 이후 시그마·로그를 정리하고, 0단계에서 그림으로 본 도함수·연쇄법칙·베이즈 갱신을 손으로 계산해 증거와 불확실성을 다룬다.',
    exercise: '두 가설의 prior×likelihood를 정규화해 posterior를 손계산한다. 반복 표본·결측·선택 규칙을 바꾸고 변동을 비교한다. 기존 Bayesian lesson001은 여기서 재사용한다.',
    check: '분수·지수·로그·그래프·조건부확률·벡터를 작은 수로 설명하고 새 증거에 따른 업데이트를 독립 계산한다. 시그마와 로그는 이 단계의 Khan 시그마·로그 영상과 3B1B 로그 기초가 맡는다. 막히면 수학 보충 4~8주를 추가한다.',
  },
  'learning-phase-2b': {
    goal: '0단계 큰 그림과 2단계 손계산 위에 편미분·기울기 벡터·행렬곱과 역행렬·고윳값·최대우도·엔트로피를 더해, 학습과 모델 비교에 쓰는 계산을 손으로 할 수 있게 한다.',
    exercise: 'f(x,y)=x²y의 편미분과 기울기 벡터를 손으로 구하고 수치 미분과 비교한다. 2×2 행렬의 역행렬·고윳값을 계산한다. 세 점에 직선을 최소제곱으로 맞추고, 가우스 잡음에서 최대우도가 제곱오차가 되는 이유를 적는다.',
    check: '편미분·기울기 벡터·행렬곱 shape·최소제곱·우도·엔트로피를 작은 수로 설명한다. 막히면 해당 영상만 다시 보고 2주 연장한다.',
  },
  'learning-phase-3': {
    goal: '손실을 줄이는 예측과 새로운 원리를 발견한다는 주장을 구분한다.',
    exercise: '행 무작위 분할과 세계 단위 분할의 성능을 비교한다. 전처리와 설정 선택은 훈련/검증 안에서 수행하고 실행 전 예상을 보존한다.',
    check: '새 세계에서의 오차·seed 변동·비용을 보고하고 누수 사례를 찾는다. 오차 허용값 0.015→0.030 변화가 모델 개선이 아닌 이유를 설명한 뒤 다음 단계로 간다.',
  },
  'learning-phase-3b': {
    goal: '모델을 실제로 학습시키고 공정하게 비교하는 도구(미니배치·모멘텀·Adam·학습률 감쇠·정규화·드롭아웃·검정·ROC·절제·누설)를 익힌다.',
    exercise: '작은 회귀 모델을 SGD와 Adam으로 학습해 학습/검증 곡선을 비교한다. L2·드롭아웃을 켜고 끄며 과적합을 진단하고, 한 부품만 바꾸고 시드를 여러 개 쓴 절제 표를 만든다.',
    check: '학습/검증 곡선을 보고 과소·과적합을 판단하고, 두 실행의 차이가 시드 변동보다 큰지 말한다. 누설 사례 하나를 찾는다.',
  },
  'learning-phase-4': {
    goal: '관찰로 식별할 수 있는 것과 추가 개입이 필요한 것을 분리한다.',
    exercise: '관측은 같고 개입 결과가 다른 두 세계를 만든다. (0.5,0.5)/(0.9,0.1)의 entropy와 기대 사후 entropy, 구간 포함률+폭, Brier와 반복 변동을 함께 계산한다.',
    check: '새 사례에서 가정·식별 가능성·추가 측정을 독립 설명한다. 필요한 정보가 없으면 보류하고, 불확실한 예측과 가설을 구별하는 측정을 혼동하지 않는다.',
  },
  'learning-phase-5': {
    goal: 'MIT 17/18 → 가상환경(venv) 준비(uv는 선택)·PyTorch 설치 → tensor → micrograd → makemore 순서. 문맥·posterior·후보·가중치·기억 중 무엇이 바뀌는지 구분한다.',
    exercise: '최소 40시간: 선수10·영상6·역전파/bigram12·3-token attention 손계산4·평가/설명8. 고정 연산 그래프를 역순으로 미분하고 수치 미분과 비교한다.',
    check: 'micrograd 전에 값/기울기 객체 메서드 수정, 행렬곱, 연쇄법칙을 도움 없이 수행한다. 미충족이면 1~2주 연장. 작은 bigram 수정이 범위이며 full GPT는 별도 선택 4주다.',
  },
  'learning-phase-5b': {
    goal: 'micrograd와 makemore 1 다음으로 MLP·활성화·초기화·정규화 층·잔차·PyTorch 학습 루프를 익혀 우리 에이전트 코드를 줄 단위로 읽는다.',
    exercise: '작은 MLP를 PyTorch로 학습한다. 초기 손실을 미리 계산해 확인하고, 고정된 한 배치를 거의 0까지 외우게 한 뒤 실제 학습으로 넘어간다. 층 shape만 보고 파라미터 수를 계산하고 코드로 맞는지 본다.',
    check: '가중치·편향·활성화·초기화·잔차·층 정규화가 우리 코드(attentive_experimenter.py)의 몇 번째 줄에 있는지 찾고 각각의 역할을 설명한다.',
  },
  'learning-phase-5c': {
    goal: '귀납 편향에서 출발해 Deep Sets → Attention → Transformer 블록 → Neural Process → Attentive NP로 이어지는 우리 에이전트의 핵심 구조를 이해한다.',
    exercise: '3-token Attention을 손으로 계산한 뒤 마스크를 포함해 코드로 구현한다. 측정 순서를 바꿔도 출력이 같은지 확인하고, 위치 정보를 넣으면 무엇이 깨지는지 본다.',
    check: '우리 모델에서 질의·열쇠·값이 각각 무엇인지, 사전 정규화를 쓰는 이유, 평균 풀링 대신 Attention을 쓴 이유를 설명한다.',
  },
  'learning-phase-5d': {
    goal: '먼저 해설 영상(MIT 6.S191 불확실성 강의부터)으로 개념을 잡은 뒤 논문을 읽는다. 무엇을 모르는지 수치로 표시하고(우연적/인식적 불확실성, 보정, 앙상블), 공식 후보를 비교하고(증거·BIC·BMA·가우스 과정), 다음 측정을 고르는(정보 이득) 방법을 익힌다.',
    exercise: '세 후보 공식의 BIC를 계산해 가중치를 정규화한다. 앙상블 예측을 구성원 분산 평균 + 평균들의 분산으로 나누고, 포함률과 폭을 함께 보고한다. 후보들이 가장 갈리는 측정을 고른다. 이어서 작은 발견 루프(약 100줄): 숨은 규칙 y=2x+잡음(σ=0.5)의 측정 함수를 만들고, x∈[0,1]의 측정 5개로 y=ax·y=ax+b·y=ax² 후보의 BIC 가중치를 구한다. x∈[0,10]에서 후보가 가장 갈리는 x를 하나씩 5번 더 측정하며 가중치 변화를 표로 남기고, 무작위 x 측정과 seed 5개로 비교한다. 후보에 정답이 없는 y=2x+0.3x³에서도 한 번 돌려 본다.',
    check: '우리 앙상블 공식(전분산 법칙)과 BIC 가중치를 손으로 재현하고, 학습 범위 밖에서 구간이 과신하는 이유(EXP-063)를 설명한다.',
  },
  'learning-phase-6': {
    goal: '강화학습 기초(Silver) → 심층 강화학습 → 월드모델 → 목표 없는 탐색 → 사후학습 강화학습 논쟁 순서로, 필요한 절을 보며 자료 수집 정책을 시험한다. 핵심 12개가 본선이고 권장·선택은 막지 않는다.',
    exercise: '작은 표 기반 환경과 학습한 전이 모델을 만든다. 같은 관측/계산 예산에서 무작위·정보 선택·강제 탐색을 비교한다.',
    check: '평가 oracle과 숨은 생성 규칙을 입력에서 제외한다. 새 seed/세계에서 실패까지 보고하고 특정 합성 세계의 우위를 보편 법칙으로 확대하지 않는다.',
  },
  'learning-phase-7': {
    goal: '벡터·뉴턴·스프링/진동을 통해 단위, 표현과 판별 가능한 관측 범위를 연결한다.',
    exercise: '단위가 맞지 않는 후보를 제외하고 원시 변수와 계산 가능한 새 조합을 비교한다. y=x와 y=x+c·x³가 갈라지는 측정 범위를 제안한다.',
    check: '새 변수가 관측에서 계산 가능한지, 두 식의 예측 차이가 측정 오차보다 큰지 설명한다. 좁은 범위의 적합을 새로운 물리 법칙 발견으로 부르지 않는다.',
  },
  'learning-phase-8': {
    goal: '기존 설명 유지·재분석·새 측정·보류가 각각 적절한 상황을 구분한다.',
    exercise: '① 원자료에 단서 있음 ② 관측 범위 밖에서만 후보 차이 ③ 필요한 정보 없음 ④ 기존 이론+잡음/오프셋의 네 조건을 만든다. 고정 trace 해석과 능동 실험 선택 비교를 분리한다.',
    check: '동일 예산·후보·관측 접근, 새 seed/세계군 평가, 실패·유지 사례를 보존한다. SHA/config/seed/의존성/체크포인트/실행 명령·비용이 없으면 원 EXP 재현으로 표시하지 않는다. 도움 없는 새 문제 수행과 수정 근거로만 진전을 판단한다.',
  },
};

export const ROADMAP = {
  version: 5,
  curriculumV4: {
    ...curriculumV4, ...curriculumV4Videos,
    // Stage 0 is new in v5 (613 min of watching x1.5-2); stage 6 is six weeks of core + recommended material (R-031 sections 5-6).
    hours: {'learning-phase-0': [15, 21], ...curriculumV4.hours, 'learning-phase-6': [52, 64]},
  },
  source: {
    url: `https://github.com/hyperdrivebeep/glorious-purpose/blob/${canonicalCommit}/PROJECT_WIKI/10_RESEARCH/CURRICULUM_V5.md`, commit: canonicalCommit,
    document: 'PROJECT_WIKI/10_RESEARCH/CURRICULUM_V5.md', checkedAt: '2026-12-13',
    verification: '버전 5(2026-12-13, DEC-026): 3Blue1Brown 큰 그림 0단계(병행)를 더하고 기존 227개를 다시 배치했으며(단계 이동 28개, 단계 안 순서 변경 39개, v3 설명대로 선택 13개, 선택 강등 3개, 택일 9쌍) 새 자료 108개(핵심 4·권장 55·선택 49)를 등급과 함께 추가. 삭제 0개. 버전 3(2026-11-18): 읽기로만 배우던 58개 개념에 해설 영상 58개와 5D 작은 발견 루프 실습 추가. 영상은 oEmbed로 존재·삽입 허용·제목·채널 확인(Stanford Online 401 영상 제외). 버전 2(2026-11-17): Glorious R-020 대조에서 빠진 개념을 메우는 2B·3B·5B·5C·5D 단계 추가, 추가 영상 57개는 oEmbed 제목·채널, 읽기 자료는 HTTP 200으로 확인. 버전 1: 제공된 로컬 정본과 공식 강의 목록/YouTube 제목·채널 확인. Glorious 공개 URL은 HTTP 404로 로컬 사본 또는 저장소 접근 권한 필요. 전체 영상 시청·자막 대조 아님. Stanford 구간은 정본의 기존 기록을 인용하며 현재 접근은 미확인.',
  },
  firstTwoWeeks: {
    sessions: [
      {session: 1, title: '실행 환경 준비 + MIT 1강 앞부분', output: 'IDLE에 print(2 + 3)을 저장·실행하고 입력을 바꾸기 전 결과를 예상한다. Stanford 도입8분은 선택이다.'},
      {session: 2, title: 'MIT 1강 나머지 + Finger Exercise', output: '입력 변경 전 예상과 실제 출력, 차이가 생긴 이유를 남긴다.'},
      {session: 3, title: 'MIT 2강과 조건문', output: '4·5·6을 각각 입력해 5 이상일 때만 출력하는 코드를 쓴다.'},
      {session: 4, title: 'MIT 2강 복습 + 새 입력', output: '어떤 측정이 기록에서 빠졌는지 선택 규칙으로 설명한다.'},
      {session: 5, title: '화면을 닫고 조건문 다시 작성', output: '경계값5와 반례4를 확인하고 AI 도움 여부를 적는다.'},
      {session: 6, title: 'MIT 3강 반복문', output: '1~10의 합55와 개수10을 반복문으로 계산한다.'},
      {session: 7, title: 'MIT 3강 연습 + 전체/선택 평균', output: '모의 측정값 [1..10]에서 전체5.5와 5 이상 선택7.5를 비교한다.'},
      {session: 8, title: '선택 규칙 바꾸기', output: '임계값5·7·11을 비교하고 선택값이 없을 때 평균을 만들지 않는다.'},
      {session: 9, title: '새 목록 + 고정 오프셋', output: '[2,4,6,8]에서 반복한다. 포함 여부를 먼저 고정한 +2 오프셋과 재선택을 구분한다.'},
      {session: 10, title: '도움 없이 설명 + 원 목록 숨기기', output: '누락값과 개수를 모르면 전체 평균을 확정할 수 없는 이유를 설명하고 필요한 정보를 적는다.'},
    ],
  },
  phases: curriculumV5.phases.map(({id, title, weeks, resources}) => ({
    id, title, weeks, ...stageNotes[id],
    resources: resources.map(({id: resourceId, ...placement}) => {
      const resource = catalog.get(resourceId);
      if (!resource) throw new Error(`curriculum-v5-data.json names unknown resource ${resourceId}`);
      return {...resource, ...placement};
    }),
  })),
};
