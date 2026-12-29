import type { Metadata } from "next";
import Link from "next/link";
import LegalLayout, { LegalSection } from "@/components/LegalLayout";

export const metadata: Metadata = {
  title: "隐私政策",
  description: "知径隐私政策：我们收集哪些信息、如何使用与存储、与第三方 AI 模型服务的共享、未成年人个人信息保护及你的权利。",
};

const UPDATED_AT = "2026 年 12 月 29 日";

const linkCls = "mx-0.5 font-medium text-brand-600 hover:text-brand-700";
const strongCls = "font-semibold text-slate-800";
const listCls = "list-disc space-y-1.5 pl-5 marker:text-slate-300";

export default function PrivacyPage() {
  return (
    <LegalLayout
      title="隐私政策"
      desc="我们深知个人信息对你的重要性。本政策说明知径如何收集、使用、存储、共享和保护你的个人信息，以及你享有的权利。请在使用前仔细阅读，特别是未成年人个人信息保护相关条款。"
      updatedAt={UPDATED_AT}
    >
      <LegalSection index={1} title="我们收集哪些信息">
        <p>我们遵循「最小必要」原则，仅收集为提供学习规划与辅导服务所必需的信息：</p>
        <ul className={listCls}>
          <li>
            <strong className={strongCls}>账号信息：</strong>用户名、密码（仅以加盐哈希形式保存，我们无法查看你的明文密码）、昵称、身份（学生 / 家长 / 老师）、年级。
          </li>
          <li>
            <strong className={strongCls}>学情档案：</strong>年级、学习目标、薄弱科目、每日可用学习时长、每周学习天数及计划周期。
          </li>
          <li>
            <strong className={strongCls}>学习记录：</strong>学习计划与每日任务、完成情况与打卡记录、学习时长、错题内容（题目、你的答案、正确答案、AI 分析、复习记录）、测验题目与作答、批改结果与得分、学情周报与辅导建议。
          </li>
          <li>
            <strong className={strongCls}>AI 对话内容：</strong>你在 AI 辅导中发送的问题、AI 的回复、会话标题与时间。
          </li>
          <li>
            <strong className={strongCls}>绑定关系：</strong>学生的邀请码，以及家长 / 老师与学生的绑定关系。
          </li>
          <li>
            <strong className={strongCls}>用量信息：</strong>AI 调用的时间、次数与 Token 用量，用于用量额度管理与平台统计。
          </li>
          <li>
            <strong className={strongCls}>内测申请信息（仅当你主动提交内测资格申请时）：</strong>你填写的昵称、身份（学生 / 家长 / 老师）、年级、希望使用的用户名和联系方式（如邮箱、QQ、微信或手机号），仅用于内测资格审核及联系你发放安装包与账号，不会公开展示。
          </li>
        </ul>
        <p>除你主动提交内测申请时填写的联系方式外，我们不会收集你的身份证号、地理位置、通讯录、相册等与本服务无关的个人信息，也不会要求你提供任何 AI 接口密钥。</p>
      </LegalSection>

      <LegalSection index={2} title="我们如何使用这些信息">
        <ul className={listCls}>
          <li>提供核心功能：生成学习计划、AI 答疑、错题复习、AI 出题与批改、学情统计与周报、家长 / 老师只读查看与辅导建议；</li>
          <li>保障账号与系统安全：登录身份验证、防止恶意刷取与滥用、故障排查；</li>
          <li>统计与分析：以汇总方式了解平台使用情况（如调用次数与用量），用于改进服务质量。</li>
        </ul>
        <p>我们不会将你的个人信息用于广告推送或与本学习服务无关的用途，也不会出售你的个人信息。</p>
      </LegalSection>

      <LegalSection index={3} title="信息的存储">
        <ul className={listCls}>
          <li>
            <strong className={strongCls}>存储地点：</strong>你的信息存储于本平台运营者部署的服务器数据库（SQLite）中，存储地点位于中华人民共和国境内。
          </li>
          <li>
            <strong className={strongCls}>保存期限：</strong>账号存续期间。账号注销后，我们将在合理期限内删除或匿名化处理你的个人信息，法律法规另有规定的除外。
          </li>
          <li>
            <strong className={strongCls}>数据备份：</strong>为防止数据丢失，我们会定期备份数据库，备份数据同样适用本政策的安全保护措施。
          </li>
        </ul>
      </LegalSection>

      <LegalSection index={4} title="信息的共享、委托处理与公开披露">
        <ul className={listCls}>
          <li>
            <strong className={strongCls}>第三方 AI 模型服务：</strong>为实现 AI 生成功能，你输入的内容（如学情档案摘要、问题、错题、作答等）会经由本平台发送给平台接入的 AI 模型服务（例如腾讯混元）以生成回复。AI 服务由平台统一接入，你无需也无法自行配置；我们仅发送生成回复所必需的内容，不会向模型服务提供你的用户名、密码等账号身份信息。
          </li>
          <li>
            <strong className={strongCls}>家长 / 老师：</strong>仅在你主动将邀请码提供给对方并完成绑定后，对方才可以只读查看你的学习统计、错题、测验记录、周报等学习信息；你可以在「设置」页查看自己的邀请码。
          </li>
          <li>
            <strong className={strongCls}>其他情形：</strong>除上述情形及法律法规规定、司法或行政机关依法要求外，未经你的同意，我们不会向任何其他第三方共享、转让或公开披露你的个人信息。
          </li>
        </ul>
      </LegalSection>

      <LegalSection index={5} title="Cookie 与登录会话">
        <p>
          我们使用浏览器 Cookie 保存登录会话（HttpOnly，有效期 30 天），仅用于在你关闭或重新打开页面后保持登录状态。我们不使用第三方广告或追踪类 Cookie。
        </p>
      </LegalSection>

      <LegalSection index={6} title="未成年人个人信息保护">
        <ul className={listCls}>
          <li>本平台面向高中学生，用户中可能包含未满 18 周岁的未成年人。我们严格遵守《中华人民共和国未成年人保护法》《儿童个人信息网络保护规定》等法律法规。</li>
          <li>
            <strong className={strongCls}>若你未满 14 周岁，请在父母或其他监护人的陪同下阅读本政策，并在取得监护人明确同意后，由监护人协助完成注册与使用。</strong>
          </li>
          <li>14 至 18 周岁的未成年人，建议在监护人知情并同意的情况下使用本平台。</li>
          <li>我们仅在实现服务功能所必需的最小范围内收集未成年人个人信息，不会收集与服务无关的信息。家长 / 老师端为只读设计，不能代替学生修改学习内容。</li>
          <li>如监护人发现未成年人未经同意注册或使用本平台，或希望查询、更正、删除未成年人的个人信息，可通过平台管理员联系我们，我们将在核实后及时处理。</li>
        </ul>
      </LegalSection>

      <LegalSection index={7} title="你的权利">
        <p>
          你可以在「设置」「学情档案」「错题本」等页面查询、更正或删除相应的个人信息（如修改昵称、调整学情档案、删除错题与对话等）。如需注销账号、删除个人信息或获取个人信息的副本，可通过平台管理员提出申请，我们将在核实身份后的合理期限内处理。
        </p>
      </LegalSection>

      <LegalSection index={8} title="信息安全">
        <p>
          我们采取以下措施保护你的信息安全：密码使用加盐哈希（scrypt）存储，任何人无法查看明文密码；登录会话 Cookie 设置为 HttpOnly；平台 AI 密钥仅保存在服务器端，不会下发给浏览器；管理后台仅平台管理员可访问。但请注意，互联网环境并非绝对安全，请妥善保管你的账号密码，不要在不信任的设备上登录。
        </p>
      </LegalSection>

      <LegalSection index={9} title="本政策的更新">
        <p>
          我们可能适时更新本政策，更新后将在本页面发布并更新「更新日期」；如发生重大变化（如收集信息范围、使用目的或共享对象发生变化），我们会通过站内公告等显著方式提示你。本政策的解释与适用以
          <Link href="/terms" className={linkCls}>
            《用户协议》
          </Link>
          为准。
        </p>
      </LegalSection>

      <LegalSection index={10} title="联系我们">
        <p>如你对本政策或个人信息保护有任何疑问、意见或投诉，可通过平台管理员（内测期间由邀请你加入的管理员负责）与我们联系。我们将在核实身份后尽快处理并回复。</p>
      </LegalSection>
    </LegalLayout>
  );
}
