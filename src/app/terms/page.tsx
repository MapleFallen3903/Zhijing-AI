import type { Metadata } from "next";
import Link from "next/link";
import LegalLayout, { LegalSection } from "@/components/LegalLayout";

export const metadata: Metadata = {
  title: "用户协议",
  description: "知径平台用户协议：服务内容、账号规则、使用规范、AI 生成内容说明与免责声明、收费说明等。",
};

const UPDATED_AT = "2026 年 12 月 28 日";

const linkCls = "mx-0.5 font-medium text-indigo-600 hover:text-indigo-700";
const strongCls = "font-semibold text-slate-800";
const listCls = "list-disc space-y-1.5 pl-5 marker:text-slate-300";

export default function TermsPage() {
  return (
    <LegalLayout
      title="用户协议"
      desc="欢迎使用知径。在注册、登录或使用本平台前，请仔细阅读并理解本协议的全部内容，特别是关于 AI 生成内容、免责声明与使用规范的条款。"
      updatedAt={UPDATED_AT}
    >
      <LegalSection index={1} title="协议的接受与适用">
        <p>
          本协议是你与知径（「高中 AI 学习规划与辅导平台」，以下简称「本平台」或「我们」）之间关于使用本平台服务所订立的协议。当你注册、登录或使用本平台的任何功能，即表示你已阅读、理解并同意接受本协议及
          <Link href="/privacy" className={linkCls}>
            《隐私政策》
          </Link>
          的全部内容。
        </p>
        <p>
          <strong className={strongCls}>如你未满 18 周岁，请在父母或其他监护人的陪同下阅读本协议，并在取得监护人同意后使用本平台。</strong>
          你开始使用本平台，即视为你与你的监护人已阅读并同意本协议。
        </p>
      </LegalSection>

      <LegalSection index={2} title="服务内容">
        <p>本平台面向高中学生及其家长、老师，提供以下服务：</p>
        <ul className={listCls}>
          <li>AI 学习计划生成：根据学情档案生成阶段规划、每周节奏与每日任务；</li>
          <li>AI 辅导答疑：全科 AI 老师的对话式答疑；</li>
          <li>错题本：错因分析、变式练习与复习提醒；</li>
          <li>测验测评：AI 出题、作答提交、自动判分与主观题批改；</li>
          <li>学情统计与 AI 周报；</li>
          <li>家长 / 老师端：通过邀请码绑定学生后只读查看学情，并获取 AI 辅导建议。</li>
        </ul>
        <p>我们可能根据运营需要、法律法规或监管要求，对服务内容进行变更、暂停或终止部分功能，并将尽可能提前在站内予以提示。</p>
      </LegalSection>

      <LegalSection index={3} title="账号注册与使用">
        <ul className={listCls}>
          <li>
            <strong className={strongCls}>如实注册：</strong>你应使用真实、合法的身份信息注册，并按页面提示选择学生或家长 / 老师身份。
          </li>
          <li>
            <strong className={strongCls}>账号安全：</strong>请妥善保管用户名和密码，不要出借、转让或出售账号；因你保管不善造成的损失由你自行承担。
          </li>
          <li>
            <strong className={strongCls}>一人一号：</strong>原则上每个用户仅注册一个账号，不得通过批量注册、虚假注册等方式滥用本平台。
          </li>
          <li>
            <strong className={strongCls}>受邀使用：</strong>本平台目前可能处于内测或邀请阶段，账号由你自行注册或由平台管理员为你开通。如发现账号存在异常登录或被他人使用，请及时联系平台管理员。
          </li>
        </ul>
      </LegalSection>

      <LegalSection index={4} title="使用规范">
        <p>你在使用本平台时应遵守法律法规及公序良俗，不得从事以下行为：</p>
        <ul className={listCls}>
          <li>发布或输入违反法律法规、危害国家安全、宣扬暴力色情、侮辱诽谤他人或其他违法违规、侵权的内容；</li>
          <li>利用 AI 功能生成、存储或传播虚假信息、违法不良信息或侵犯他人合法权益的内容；</li>
          <li>以任何方式干扰、破坏本平台的正常运行，包括但不限于恶意刷取 AI 接口、绕过用量限制、爬虫抓取、攻击服务器、逆向工程或规避安全措施；</li>
          <li>冒充他人或本平台，或利用本平台从事作弊、代写、替考等违反考试与学术诚信的行为；</li>
          <li>其他违反法律法规、本协议或损害本平台及其他用户合法权益的行为。</li>
        </ul>
        <p>如你违反上述规范，我们有权视情节采取警告、限制或暂停功能、封禁账号等措施，并保留依法追究责任的权利。</p>
      </LegalSection>

      <LegalSection index={5} title="AI 生成内容说明与免责声明">
        <ul className={listCls}>
          <li>
            <strong className={strongCls}>内容由 AI 生成：</strong>本平台的学习计划、每周节奏与每日任务、AI 老师回复、错因分析与变式题、测验题目、批改结果与解析、学情周报、辅导建议等内容均由人工智能模型自动生成。
          </li>
          <li>
            <strong className={strongCls}>仅供参考：</strong>AI 生成内容可能存在错误、遗漏、不准确或已过时的信息，仅作为学习辅助参考，不构成任何形式的学业、升学、考试结果承诺，也不构成医疗、心理、法律等专业意见。
            <strong className={strongCls}>请以教材、课程标准及任课老师的讲解为准。</strong>
          </li>
          <li>
            <strong className={strongCls}>成绩参考：</strong>测验得分、学习统计与周报仅用于帮助你了解学习情况，不代表学校成绩或任何官方评价。
          </li>
          <li>
            <strong className={strongCls}>AI 标识：</strong>本平台已按照相关法律法规要求，在 AI 生成内容所在页面显著标注「AI 生成」「内容由 AI 生成，仅供参考」等标识。你不得删除、篡改、伪造或隐匿上述标识后传播相关内容。
          </li>
          <li>
            <strong className={strongCls}>合理使用：</strong>请勿将 AI 生成的内容不加核实直接用于考试、竞赛、作业提交等场景；因依赖 AI 生成内容而产生的任何后果，由使用者自行承担。
          </li>
        </ul>
      </LegalSection>

      <LegalSection index={6} title="收费说明">
        <p>
          本平台目前处于<strong className={strongCls}>内测与免费阶段</strong>，不向用户收取任何费用，AI 能力由平台统一提供，你无需配置任何接口或密钥。
        </p>
        <p>
          如未来对部分功能或内容收费，我们将在收费前通过站内公告等方式<strong className={strongCls}>明确公示收费项目、收费标准与规则</strong>，由你自愿选择是否购买；不会对已免费开放的功能进行追溯收费。
        </p>
      </LegalSection>

      <LegalSection index={7} title="知识产权">
        <ul className={listCls}>
          <li>本平台的界面设计、程序代码、文字、图形与标识等知识产权归平台运营者或相关权利人所有，未经许可不得复制、传播或用于商业用途。</li>
          <li>你在本平台录入的题目、答案、对话及其他内容，你应保证拥有合法权利；你授权我们在为你提供服务所必需的范围内存储、处理和使用上述内容（包括发送给 AI 模型服务以生成回复）。</li>
          <li>AI 生成内容可供你在个人学习范围内使用；将其用于公开发布或商业用途时，请自行核实内容并遵守相关法律法规。</li>
        </ul>
      </LegalSection>

      <LegalSection index={8} title="服务的变更、中断与终止">
        <ul className={listCls}>
          <li>因系统维护、升级、不可抗力、网络故障、第三方服务（如 AI 模型接口、云服务）异常等原因，服务可能出现中断、延迟或部分功能不可用；我们将尽力及时恢复，但对由此造成的间接损失不承担责任。</li>
          <li>本平台仍处于持续完善阶段，部分功能可能调整或下线；我们会尽量提前提示。</li>
          <li>如你严重违反本协议，我们有权中止或终止向你提供服务。</li>
        </ul>
      </LegalSection>

      <LegalSection index={9} title="未成年人保护">
        <p>
          本平台高度重视未成年人个人信息与合法权益的保护。未成年人使用本平台，应事先取得监护人的同意与指导；家长 / 老师端仅能在学生主动提供邀请码并完成绑定后
          <strong className={strongCls}>只读</strong>
          查看学情，不能代替学生作答或修改内容。具体规则详见
          <Link href="/privacy" className={linkCls}>
            《隐私政策》
          </Link>
          。
        </p>
      </LegalSection>

      <LegalSection index={10} title="协议的修改">
        <p>
          我们可能适时修订本协议。修订后的协议将在本页面公布并更新「更新日期」，重大变更我们将通过站内公告等显著方式提示。修订生效后你继续使用本平台，即视为接受修订后的协议；如你不同意，请停止使用并申请注销账号。
        </p>
      </LegalSection>

      <LegalSection index={11} title="联系我们">
        <p>如你对本协议有任何疑问、意见或投诉，或需要行使与本协议相关的权利，可通过平台管理员（内测期间由邀请你加入的管理员负责）与我们联系。我们将在核实身份后尽快处理并回复。</p>
      </LegalSection>
    </LegalLayout>
  );
}
